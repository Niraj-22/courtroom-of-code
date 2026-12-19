"""Proof that a trial came from this server, so a shared case can't be written by hand.

Nothing about a trial is stored until it is shared, so the visitor holds it, and sharing sends it
back. The signature is what stops someone sending a made-up verdict.
"""

import hashlib
import hmac
import json
from datetime import UTC, date, datetime, timedelta
from typing import Any

MAX_AGE = timedelta(days=2)


def _signature(trial: dict[str, Any], secret: str, day: str) -> str:
    body = json.dumps(trial, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hmac.new(secret.encode(), f"trial\n{day}\n{body}".encode(), hashlib.sha256).hexdigest()


def sign(trial: dict[str, Any], secret: str, now: datetime | None = None) -> str:
    if not secret:
        raise RuntimeError("SIGNING_SECRET is not set")
    day = (now or datetime.now(UTC)).date().isoformat()
    return f"{day}.{_signature(trial, secret, day)}"


def verify(token: str, trial: dict[str, Any], secret: str, now: datetime | None = None) -> bool:
    day, _, signature = token.partition(".")
    if not secret or not signature:
        return False
    try:
        issued = date.fromisoformat(day)
    except ValueError:
        return False
    if not hmac.compare_digest(signature.encode(), _signature(trial, secret, day).encode()):
        return False
    return (now or datetime.now(UTC)).date() - issued <= MAX_AGE
