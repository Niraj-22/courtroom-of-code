import json
import uuid
from datetime import UTC, datetime, timedelta

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.llm import LLMBusy
from app.signing import sign
from main import app, get_llm
from tests.conftest import SQL_SAMPLE
from tests.test_trial import LINE, FakeLLM, defence, prosecution, verdict

SECRET = "test-secret"


def configure(db_url, **changes):
    values = {
        "database_url": db_url,
        "signing_secret": SECRET,
        "groq_api_key": "k",
        "trials_per_minute": 1000,  # the minute rule has its own test
    } | changes
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, **values)


@pytest.fixture
def api(db_url):
    configure(db_url)
    yield TestClient(app)
    app.dependency_overrides.clear()


def use_llm(*replies) -> FakeLLM:
    llm = FakeLLM(*replies)
    app.dependency_overrides[get_llm] = lambda: llm
    return llm


def sse(text: str) -> list[tuple[str, dict]]:
    out = []
    for block in text.split("\n\n"):
        lines = [ln for ln in block.split("\n") if ln and not ln.startswith(":")]
        if lines:
            name = next(ln[7:] for ln in lines if ln.startswith("event: "))
            data = next(ln[6:] for ln in lines if ln.startswith("data: "))
            out.append((name, json.loads(data)))
    return out


def try_case(api, code=SQL_SAMPLE, language="python", **kwargs):
    return api.post("/api/trials", json={"code": code, "language": language}, **kwargs)


def full_trial(api) -> dict:
    use_llm(prosecution(), defence(), verdict())
    events = dict(sse(try_case(api).text))
    return {
        "code": SQL_SAMPLE,
        "language": "python",
        "charges": events["charges"],
        "defence": events["defence"],
        "verdict": events["verdict"],
        "token": events["done"]["token"],
    }


def test_a_trial_streams_in_order_and_ends_with_a_token(api):
    use_llm(prosecution(), defence(), verdict())
    response = try_case(api)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.headers["cache-control"] == "no-store"
    assert [name for name, _ in sse(response.text)] == ["charges", "defence", "verdict", "done"]
    assert response.text.startswith(": ready")


def test_nothing_is_stored_by_a_trial(api, db_url):
    use_llm(prosecution(), defence(), verdict())
    try_case(api)
    with psycopg.connect(db_url) as db:
        assert db.execute("select count(*) from cases").fetchone()[0] == 0


@pytest.mark.parametrize(
    ("code", "expected"),
    [("", "empty"), ("a\x00b", "binary"), ("x\n" * 151, "too_long"), ("x" * 9000, "too_big")],
)
def test_code_that_cannot_be_tried_is_explained_and_costs_nothing(api, code, expected):
    llm = use_llm()
    response = try_case(api, code=code)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == expected and response.json()["error"]["message"]
    assert llm.calls == []


def test_unknown_language_and_malformed_body_are_bad_requests(api):
    use_llm()
    assert try_case(api, language="klingon").json()["error"]["code"] == "bad_request"
    assert api.post("/api/trials", json={"nope": 1}).json()["error"]["code"] == "bad_request"


def test_visitors_have_an_hourly_allowance(api):
    for _ in range(4):
        use_llm(prosecution(), defence(), verdict())
        try_case(api)
    use_llm(prosecution(), defence(), verdict())
    response = try_case(api)
    assert response.status_code == 429 and response.json()["error"]["code"] == "visitor_limit"


def test_a_busy_minute_says_how_long_to_wait(api, db_url):
    configure(db_url, trust_proxy=True, trials_per_minute=2)
    for i in range(2):
        use_llm(prosecution(), defence(), verdict())
        try_case(api, headers={"x-real-ip": f"203.0.113.{i}"})
    use_llm(prosecution(), defence(), verdict())
    response = try_case(api, headers={"x-real-ip": "203.0.113.99"})
    assert response.status_code == 429 and response.json()["error"]["code"] == "court_busy"
    wait = response.json()["error"]["retry_after"]
    assert 1 <= wait <= 60 and response.headers["retry-after"] == str(wait)


def test_a_case_that_never_started_is_refunded(api):
    for _ in range(6):
        use_llm(LLMBusy())
        events = sse(try_case(api).text)
        assert events[-1][0] == "error" and events[-1][1]["code"] == "busy"


def test_a_case_that_failed_halfway_keeps_what_was_said_and_is_not_refunded(api):
    for _ in range(4):
        use_llm(prosecution(), LLMBusy())
        names = [n for n, _ in sse(try_case(api).text)]
        assert names == ["charges", "error"]
    use_llm(prosecution(), defence(), verdict())
    assert try_case(api).status_code == 429


def test_sharing_stores_the_case_and_serves_a_page(api):
    trial = full_trial(api)
    response = api.post("/api/cases", json=trial)
    assert response.status_code == 200
    body = response.json()
    assert uuid.UUID(body["id"]) and body["url"].endswith(f"/c/{body['id']}")
    page = api.get(f"/c/{body['id']}")
    assert page.status_code == 200 and page.headers["content-type"].startswith("text/html")
    assert "SQL injection" in page.text and "GUILTY" in page.text.upper()
    assert f'content="http://testserver/api/og/{body["id"]}.png"' in page.text
    assert 'name="robots" content="noindex' in page.text
    assert api.get(f"/api/og/{body['id']}.png").headers["content-type"] == "image/png"


def test_a_forged_or_edited_trial_cannot_be_shared(api):
    trial = full_trial(api)
    forged = {**trial, "verdict": {**trial["verdict"], "verdict": "not_guilty"}}
    assert api.post("/api/cases", json=forged).status_code == 403
    assert api.post("/api/cases", json={**trial, "code": "x = 1"}).status_code == 403
    assert (
        api.post("/api/cases", json={**trial, "token": "2026-01-01.abc"}).json()["error"]["code"]
        == "bad_token"
    )
    assert api.post("/api/cases", json={"hello": "world"}).json()["error"]["code"] == "bad_request"


def test_an_old_token_expires(api):
    trial = full_trial(api)
    payload = {k: trial[k] for k in ("code", "language", "charges", "defence", "verdict")}
    old = sign(payload, SECRET, datetime.now(UTC) - timedelta(days=5))
    assert (
        api.post("/api/cases", json={**trial, "token": old}).json()["error"]["code"] == "bad_token"
    )


def test_a_case_page_cannot_be_used_to_inject_markup(api):
    evil = "<script>alert(1)</script>"
    code = SQL_SAMPLE + f"\n# {evil}\n"
    use_llm(prosecution(), defence(), verdict())
    events = dict(sse(try_case(api, code=code).text))
    events["charges"]["opening"] = evil
    payload = {
        "code": code,
        "language": "python",
        "charges": events["charges"],
        "defence": events["defence"],
        "verdict": events["verdict"],
    }
    token = sign(payload, SECRET)
    case_id = api.post("/api/cases", json={**payload, "token": token}).json()["id"]
    page = api.get(f"/c/{case_id}").text
    assert "<script>alert" not in page and "&lt;script&gt;" in page


def test_dead_case_links_are_pages_not_json(api):
    for bad in ("nope", str(uuid.UUID(int=0))):
        page = api.get(f"/c/{bad}")
        assert page.status_code == 404 and page.headers["content-type"].startswith("text/html")
        assert api.get(f"/api/og/{bad}.png").status_code == 404


def test_a_case_with_no_charges_can_be_shared_too(api):
    use_llm(prosecution(charges=[]))
    events = dict(sse(try_case(api).text))
    payload = {
        "code": SQL_SAMPLE,
        "language": "python",
        "charges": events["charges"],
        "defence": None,
        "verdict": events["verdict"],
    }
    case_id = api.post("/api/cases", json={**payload, "token": events["done"]["token"]}).json()[
        "id"
    ]
    page = api.get(f"/c/{case_id}").text
    assert "NOT GUILTY" in page.upper()
    assert "The fix the court ordered" not in page  # nothing was ordered, so no empty box
    assert "The judge" not in page and "The defence" not in page


def test_ready_reports_without_revealing(api, db_url):
    configure(db_url, trust_proxy=True)
    ok = api.get("/api/ready", headers={"x-real-ip": "203.0.113.9"})
    assert ok.status_code == 200 and all(ok.json().values())
    configure(
        "postgresql://u:hunter2@127.0.0.1:1/x?connect_timeout=1", groq_api_key="", signing_secret=""
    )
    bad = api.get("/api/ready")
    assert bad.status_code == 503 and "hunter2" not in bad.text
    assert bad.json() == {
        "ai_key": False,
        "signing_secret": False,
        "visitor_ip": False,
        "assets": True,
        "database": False,
    }


def test_visitors_are_told_apart_only_by_a_trusted_header(api, db_url):
    def go(ip):
        use_llm(prosecution(), defence(), verdict())
        return try_case(api, headers={"x-real-ip": ip}).status_code

    configure(db_url, trust_proxy=False)
    assert [go(f"203.0.113.{i}") for i in range(5)][-1] == 429
    configure(db_url, trust_proxy=True)
    assert go("203.0.113.99") == 200


def test_database_outage_is_friendly(api):
    use_llm(prosecution(), defence(), verdict())
    configure("postgresql://x:x@127.0.0.1:1/x?connect_timeout=1")
    response = try_case(api)
    assert response.status_code == 503 and response.json()["error"]["code"] == "unavailable"


def test_the_line_in_the_sample_is_where_the_tests_think_it_is():
    assert "SELECT" in SQL_SAMPLE.splitlines()[LINE - 1]


def test_the_shared_page_colours_the_code():
    from app.share import highlight

    kinds = {k for line in ("def f(x):  # note", '    return "a" + 1') for k, _ in highlight(line)}
    assert {"keyword", "function", "string", "number", "comment"} <= kinds


def test_every_shared_page_credits_its_author():
    from app.share import case_page

    page = case_page(None, "https://x.test")  # the "no such case" page uses the same layout
    assert "Built by" in page and 'href="https://niraj-chordia.vercel.app/"' in page
