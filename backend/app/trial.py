"""One trial: three speeches, each checked against the code before anyone hears it."""

import ast
import difflib
import json
import logging
import time
from collections import Counter
from collections.abc import Iterator
from typing import Any

from pydantic import BaseModel, ValidationError

from app import prompts
from app.code import prepare
from app.grounding import (
    apply_patch,
    ground_answers,
    ground_charges,
    ground_rulings,
    verdict_of,
)
from app.language import NAMES, detect_language
from app.llm import LLM, InvalidOutput, LLMBusy, LLMUnavailable
from app.schemas import SCHEMAS, Defence, Prosecution, Verdict

log = logging.getLogger("court")
Event = dict[str, Any]
TOKENS = {Prosecution: 1600, Defence: 1400, Verdict: 2200}


class _BadOutput(Exception):
    pass


def _ask[T: BaseModel](
    llm: LLM, messages: list[dict[str, str]], model: type[T], stats: Counter
) -> T:
    """Ask once, and once more if the answer isn't valid. Provider trouble is not retried here."""
    for _ in range(2):
        try:
            reply = llm.complete(messages, SCHEMAS[model], TOKENS[model])
            stats["calls"] += 1
            stats["prompt_tokens"] += reply.prompt_tokens
            stats["completion_tokens"] += reply.completion_tokens
            return model.model_validate_json(reply.text)
        except (InvalidOutput, ValidationError):
            stats["invalid_output"] += 1
            messages = [*messages, prompts.RETRY]
    raise _BadOutput


def _error(code: str, message: str) -> Event:
    return {"type": "error", "data": {"code": code, "message": message}}


ERRORS = {
    "busy": "The court is fully booked right now. Try again in a minute.",
    "ai_unavailable": "The judge didn't turn up. Try again in a minute.",
    "bad_output": "The court reporter lost the transcript. Try again.",
}


def run_trial(code: str, language: str, llm: LLM) -> Iterator[Event]:
    """Yields `charges`, `defence` and `verdict` events as each is ready, or an `error`."""
    started = time.perf_counter()
    lines = prepare(code)
    stats: Counter = Counter()
    try:
        yield from _trial(lines, language, llm, stats)
    except LLMBusy:
        yield _error("busy", ERRORS["busy"])
    except LLMUnavailable:
        yield _error("ai_unavailable", ERRORS["ai_unavailable"])
    except _BadOutput:
        yield _error("bad_output", ERRORS["bad_output"])
    finally:
        # Counts only. The code on trial must never reach the logs.
        stats["ms"] = round((time.perf_counter() - started) * 1000)
        stats["lines"] = len(lines)
        log.info(json.dumps({"event": "trial", **stats}))


def _trial(lines: list[str], language: str, llm: LLM, stats: Counter) -> Iterator[Event]:
    detected = detect_language("\n".join(lines), language)
    note = ""
    if detected:
        note = (
            f"The visitor labelled this code as {NAMES[language]}, but it is written in {NAMES[detected]}. "
            f"Judge it as {NAMES[detected]}, and say so in your opening, in a few words."
        )
        stats["language_corrected"] += 1
        language = detected
    messages = prompts.prosecution_messages(lines, language, note)
    charges: list = []
    for attempt in range(2):
        prosecution = _ask(llm, messages, Prosecution, stats)
        charges, dropped = ground_charges(prosecution.charges, lines)
        stats["charges_dropped"] += len(dropped)
        if charges or not prosecution.charges or attempt:
            break
        messages = [*messages, prompts.rejected_charges(dropped)]

    yield {
        "type": "charges",
        "data": {
            "opening": prosecution.opening,
            "language": language,
            "charges": [{"number": n, **c.model_dump()} for n, c in enumerate(charges, 1)],
        },
    }
    if not charges:
        yield {
            "type": "verdict",
            "data": _acquittal("The prosecution found nothing worth charging."),
        }
        return

    defence = _ask(
        llm, prompts.defence_messages(lines, language, prosecution.opening, charges), Defence, stats
    )
    answers = ground_answers(defence.answers, len(charges))
    yield {
        "type": "defence",
        "data": {"opening": defence.opening, "answers": [a.model_dump() for a in answers]},
    }

    raw = _ask(llm, prompts.judge_messages(lines, language, charges, answers), Verdict, stats)
    rulings = ground_rulings(raw.rulings, charges)
    guilty_lines = [c.line for c, r in zip(charges, rulings, strict=True) if r.guilty]
    patched, used, patch_dropped = apply_patch(
        lines, raw.patch if guilty_lines else [], guilty_lines
    )
    stats["edits_dropped"] += len(patch_dropped)
    changed = bool(used) and patched != lines
    if changed and _breaks_python(language, lines, patched):
        stats["patch_rejected_syntax"] += 1
        changed = False
    yield {
        "type": "verdict",
        "data": {
            "summary": raw.summary,
            "verdict": verdict_of(rulings, len(used) if changed else 0),
            "rulings": [r.model_dump() for r in rulings],
            "edits": [e.model_dump() for e in used] if changed else [],
            "patched_code": "\n".join(patched) if changed else None,
            "diff": _diff(lines, patched) if changed else None,
        },
    }


def _parses(code: list[str]) -> bool:
    try:
        ast.parse("\n".join(code))
    except (SyntaxError, ValueError):
        return False
    return True


def _breaks_python(language: str, before: list[str], after: list[str]) -> bool:
    """A fix that stops working Python from compiling is worse than no fix."""
    return language.lower() in ("python", "py") and _parses(before) and not _parses(after)


def _diff(before: list[str], after: list[str]) -> str:
    return "\n".join(difflib.unified_diff(before, after, "original", "patched", lineterm="", n=2))


def _acquittal(summary: str) -> dict[str, Any]:
    return {
        "summary": summary,
        "verdict": "not_guilty",
        "rulings": [],
        "edits": [],
        "patched_code": None,
        "diff": None,
    }
