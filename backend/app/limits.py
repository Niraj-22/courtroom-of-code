"""Rate limits kept in Postgres, because serverless instances don't share memory."""

import hashlib
import hmac
import ipaddress
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import psycopg

# A case costs about 2.5K to 6K tokens and the free plan allows 8K a minute and 200K a day.
PER_VISITOR_HOURLY = 4
PER_DAY = 30
PER_MINUTE = 2
SHARES_PER_VISITOR_HOURLY = 10
SHARES_PER_DAY = 60


class LimitReached(Exception):
    def __init__(self, scope: str, retry_after: int = 0):
        super().__init__(scope)
        self.scope = scope
        self.retry_after = retry_after


@dataclass(frozen=True)
class Turn:
    counters: tuple[tuple[str, datetime], ...]


def visitor_key(ip: str, secret: str) -> str:
    if not secret:
        raise RuntimeError("SIGNING_SECRET is not set")
    try:
        address = ipaddress.ip_address(ip)
        if address.version == 6:  # one household usually owns a whole /64
            ip = str(ipaddress.ip_network(f"{ip}/64", strict=False))
    except ValueError:
        pass
    return hmac.new(secret.encode(), ip.encode(), hashlib.sha256).hexdigest()[:32]


def _take_all(db: psycopg.Connection, counters: list[tuple[str, str, datetime, int]]) -> Turn:
    """Add one to every (scope, key, window, limit), or raise LimitReached and add to none."""
    with db.transaction():
        yesterday = datetime.now(UTC) - timedelta(days=1)
        db.execute("delete from usage where window_start < %s", [yesterday])
        for scope, key, window, limit in counters:
            # The check and the increment are one statement, so parallel requests can't slip past.
            row = db.execute(
                """
                insert into usage (key, window_start, count) values (%s, %s, 1)
                on conflict (key, window_start) do update set count = usage.count + 1
                where usage.count < %s
                returning count
                """,
                [key, window, limit],
            ).fetchone()
            if row is None:
                raise LimitReached(scope)
    return Turn(tuple((key, window) for _, key, window, _ in counters))


def _windows() -> tuple[datetime, datetime, datetime, int]:
    now = datetime.now(UTC)
    minute = now.replace(second=0, microsecond=0)
    hour = minute.replace(minute=0)
    return minute, hour, hour.replace(hour=0), 60 - now.second


def take_trial(
    db: psycopg.Connection,
    visitor: str,
    per_visitor: int = PER_VISITOR_HOURLY,
    per_day: int = PER_DAY,
    per_minute: int = PER_MINUTE,
) -> Turn:
    """Use one case, or raise LimitReached. All three counters move together or not at all."""
    minute, hour, day, until_next_minute = _windows()
    try:
        return _take_all(
            db,
            [
                ("visitor", f"visitor:{visitor}", hour, per_visitor),
                ("site", "site", day, per_day),
                ("court", "court", minute, per_minute),
            ],
        )
    except LimitReached as error:
        raise LimitReached(error.scope, until_next_minute) from error


def take_share(
    db: psycopg.Connection,
    visitor: str,
    per_visitor: int = SHARES_PER_VISITOR_HOURLY,
    per_day: int = SHARES_PER_DAY,
) -> Turn:
    _, hour, day, _ = _windows()
    return _take_all(
        db,
        [("visitor", f"share:{visitor}", hour, per_visitor), ("site", "shares", day, per_day)],
    )


def refund(db: psycopg.Connection, turn: Turn) -> None:
    for key, window in turn.counters:
        db.execute(
            "update usage set count = greatest(count - 1, 0) where key = %s and window_start = %s",
            [key, window],
        )
