from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import psycopg
import pytest

from app.limits import LimitReached, refund, take_share, take_trial, visitor_key


def attempt(db_url, visitor="v1", **limits) -> str:
    with psycopg.connect(db_url) as db:
        try:
            take_trial(
                db, visitor, **({"per_visitor": 3, "per_day": 100, "per_minute": 100} | limits)
            )
            return "ok"
        except LimitReached as error:
            return error.scope


def test_visitor_limit(db_url):
    assert [attempt(db_url) for _ in range(4)] == ["ok", "ok", "ok", "visitor"]
    assert attempt(db_url, "someone-else") == "ok"


def test_site_limit(db_url):
    assert attempt(db_url, "a", per_day=1) == "ok"
    assert attempt(db_url, "b", per_day=1) == "site"


def test_only_a_few_cases_fit_in_one_minute_and_the_visitor_is_told_how_long(db_url):
    assert [attempt(db_url, f"v{i}", per_minute=2) for i in range(3)] == ["ok", "ok", "court"]
    with psycopg.connect(db_url) as db, pytest.raises(LimitReached) as error:
        take_trial(db, "late", per_visitor=3, per_day=100, per_minute=2)
    assert 1 <= error.value.retry_after <= 60


def test_a_turned_away_visitor_loses_nothing(db_url):
    attempt(db_url, "a", per_minute=1)
    attempt(db_url, "b", per_minute=1)
    with psycopg.connect(db_url) as db:
        assert db.execute("select count(*) from usage where key = 'visitor:b'").fetchone()[0] == 0


def test_simultaneous_requests_cannot_slip_past(db_url):
    with ThreadPoolExecutor(12) as pool:
        results = list(pool.map(lambda _: attempt(db_url), range(12)))
    assert results.count("ok") == 3


def test_refund_gives_the_turn_back(db_url):
    with psycopg.connect(db_url) as db:
        turn = take_trial(db, "v1", per_visitor=1, per_day=10, per_minute=10)
        refund(db, turn)
    assert attempt(db_url, per_visitor=1) == "ok"


def test_old_counters_are_deleted(db_url):
    with psycopg.connect(db_url) as db:
        db.execute(
            "insert into usage values ('visitor:old', %s, 1)",
            [datetime.now(UTC) - timedelta(days=2)],
        )
    attempt(db_url)
    with psycopg.connect(db_url) as db:
        assert db.execute("select count(*) from usage where key = 'visitor:old'").fetchone()[0] == 0


def test_sharing_has_its_own_limits(db_url):
    with psycopg.connect(db_url) as db:
        take_share(db, "v1", per_visitor=1, per_day=10)
        with pytest.raises(LimitReached) as error:
            take_share(db, "v1", per_visitor=1, per_day=10)
    assert error.value.scope == "visitor"
    assert attempt(db_url, "v1") == "ok"  # and doesn't use up the trials


def test_visitor_key_hides_the_ip():
    key = visitor_key("203.0.113.9", "secret")
    assert "203" not in key and key == visitor_key("203.0.113.9", "secret")
    assert key != visitor_key("203.0.113.9", "other")
    assert visitor_key("2001:db8:1:2::1", "s") == visitor_key("2001:db8:1:2:ffff::9", "s")


def test_secret_is_required():
    with pytest.raises(RuntimeError):
        visitor_key("203.0.113.9", "")
