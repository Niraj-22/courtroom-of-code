import json
import logging
from collections.abc import Iterator
from typing import Annotated, Any
from uuid import UUID

import psycopg
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, ValidationError

from app.code import CodeError, prepare
from app.config import Settings, get_settings
from app.db import get_case, save_case
from app.limits import LimitReached, refund, take_share, take_trial, visitor_key
from app.llm import LLM, GroqLLM
from app.schemas import Language, SharedTrial
from app.share import assets_present, case_page, headline_of, preview_image
from app.signing import sign, verify
from app.trial import run_trial

logging.basicConfig(level=logging.WARNING, format="%(message)s")
logging.getLogger("court").setLevel(logging.INFO)
log = logging.getLogger("court")

app = FastAPI(title="Courtroom of Code API", docs_url="/api/docs", openapi_url="/api/openapi.json")


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, **extra: Any):
        self.status, self.code, self.message, self.extra = status, code, message, extra


LIMITS = {
    "visitor": (429, "visitor_limit", "That's four cases this hour. The court reopens soon."),
    "site": (429, "site_limit", "Today's docket is full. New cases open tomorrow."),
}
BAD_TOKEN = (
    403,
    "bad_token",
    "That trial can't be shared. Run it again and share it straight away.",
)
UNAVAILABLE = (503, "unavailable", "Something broke on our side. Try again in a minute.")


def _error(
    status: int, code: str, message: str, headers: dict | None = None, **extra: Any
) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message, **extra}}, status, headers)


@app.exception_handler(ApiError)
def on_api_error(_: Request, error: ApiError) -> JSONResponse:
    headers = (
        {"Retry-After": str(error.extra["retry_after"])} if "retry_after" in error.extra else None
    )
    return _error(error.status, error.code, error.message, headers, **error.extra)


@app.exception_handler(RequestValidationError)
def on_bad_request(request: Request, _: RequestValidationError) -> JSONResponse:
    if request.url.path.startswith("/api/og/"):
        return _error(404, "not_found", "There's no such case.")
    return _error(
        422, "bad_request", "That request wasn't a code and a language. Check them and try again."
    )


@app.exception_handler(psycopg.Error)
def on_database_error(_: Request, error: psycopg.Error) -> JSONResponse:
    log.error("database error: %s", type(error).__name__)
    return _error(*UNAVAILABLE)


SettingsDep = Annotated[Settings, Depends(get_settings)]


def get_llm(settings: SettingsDep) -> LLM:
    if not settings.groq_api_key:
        log.error("The AI key is not set, so every case will fail")
    return GroqLLM(settings.groq_api_key, settings.groq_model)


def client_ip(request: Request, settings: Settings) -> str:
    if settings.trust_proxy and (ip := request.headers.get("x-real-ip")):
        return ip
    return request.client.host if request.client else "unknown"


def base_url(request: Request, settings: Settings) -> str:
    """The address this visitor is using, so link previews work on any domain."""
    if settings.public_base_url:
        return settings.public_base_url.rstrip("/")
    scheme = request.url.scheme
    if settings.trust_proxy:
        scheme = request.headers.get("x-forwarded-proto", scheme)
    return f"{scheme}://{request.url.netloc}"


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/ready")
def ready(request: Request, settings: SettingsDep) -> JSONResponse:
    """Whether a deployment is fully set up. Only ever answers yes or no, never a value."""
    checks = {
        "ai_key": bool(settings.groq_api_key),
        "signing_secret": bool(settings.signing_secret),
        "visitor_ip": settings.trust_proxy and "x-real-ip" in request.headers,
        "assets": assets_present(),
        "database": False,
    }
    try:
        with psycopg.connect(settings.database_url, connect_timeout=8) as db:
            db.execute("select 1 from cases, usage limit 1")
        checks["database"] = True
    except psycopg.Error as error:
        log.error("database not ready: %s", type(error).__name__)
    return JSONResponse(checks, 200 if all(checks.values()) else 503)


class TrialRequest(BaseModel):
    code: str
    language: Language


def _sse(name: str, data: dict[str, Any]) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False, separators=(',', ':'))}\n\n"


@app.post("/api/trials")
def put_on_trial(
    body: TrialRequest,
    request: Request,
    settings: SettingsDep,
    llm: Annotated[LLM, Depends(get_llm)],
) -> StreamingResponse:
    try:
        prepare(body.code)
    except CodeError as error:
        raise ApiError(422, error.code, error.message) from error
    visitor = visitor_key(client_ip(request, settings), settings.signing_secret)

    with psycopg.connect(settings.database_url) as db:
        try:
            turn = take_trial(
                db,
                visitor,
                per_visitor=settings.trials_per_visitor_hour,
                per_day=settings.trials_per_day,
                per_minute=settings.trials_per_minute,
            )
        except LimitReached as error:
            if error.scope == "court":
                raise ApiError(
                    429,
                    "court_busy",
                    "The court is hearing other cases. Please wait a moment.",
                    retry_after=error.retry_after,
                ) from error
            raise ApiError(*LIMITS[error.scope]) from error

    def stream() -> Iterator[str]:
        yield ": ready\n\n"  # lets the browser see the headers before the first speech is ready
        heard: dict[str, dict] = {}
        failed_at_start = False
        for event in run_trial(body.code, body.language, llm):
            if event["type"] == "error":
                failed_at_start = not heard
            else:
                heard[event["type"]] = event["data"]
            yield _sse(event["type"], event["data"])
        if "verdict" in heard:
            trial = {
                "code": body.code,
                "language": body.language,
                "charges": heard["charges"],
                "defence": heard.get("defence"),
                "verdict": heard["verdict"],
            }
            yield _sse("done", {"token": sign(trial, settings.signing_secret)})
        if failed_at_start:  # nothing was said, so nothing was spent
            try:
                with psycopg.connect(settings.database_url) as db:
                    refund(db, turn)
            except psycopg.Error:
                log.error("could not refund a failed case")

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@app.post("/api/cases")
async def share_case(request: Request, settings: SettingsDep) -> JSONResponse:
    try:
        raw = await request.json()
        token = raw.pop("token")
        trial = SharedTrial.model_validate(raw)
    except (ValueError, KeyError, AttributeError, ValidationError) as error:
        raise ApiError(422, "bad_request", "That isn't a finished trial.") from error
    if not isinstance(token, str) or not verify(token, raw, settings.signing_secret):
        raise ApiError(*BAD_TOKEN)

    visitor = visitor_key(client_ip(request, settings), settings.signing_secret)
    with psycopg.connect(settings.database_url) as db:
        try:
            take_share(db, visitor)
        except LimitReached as error:
            raise ApiError(*LIMITS[error.scope]) from error
        result = trial.model_dump()
        case_id = save_case(
            db,
            trial.charges.language or trial.language,
            trial.verdict.verdict,
            headline_of(result),
            result,
        )
    return JSONResponse({"id": str(case_id), "url": f"{base_url(request, settings)}/c/{case_id}"})


CACHED = {"Cache-Control": "public, max-age=3600"}
PAGE_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; "
        "base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
}


def _find(case_id: UUID, settings: Settings):
    with psycopg.connect(settings.database_url) as db:
        return get_case(db, case_id)


@app.get("/api/og/{case_id}.png")
def get_preview_image(case_id: UUID, settings: SettingsDep) -> Response:
    case = _find(case_id, settings)
    if case is None:
        raise ApiError(404, "not_found", "There's no such case.")
    return Response(preview_image(case), media_type="image/png", headers=CACHED)


@app.get("/c/{case_id}", response_class=HTMLResponse)
def get_case_page(case_id: str, request: Request, settings: SettingsDep) -> HTMLResponse:
    try:
        case = _find(UUID(case_id), settings)
    except ValueError:  # not an id at all: just a dead link
        case = None
    page = case_page(case, base_url(request, settings))
    if case is None:
        return HTMLResponse(page, 404, PAGE_HEADERS | {"Cache-Control": "no-store"})
    return HTMLResponse(page, 200, PAGE_HEADERS | CACHED)
