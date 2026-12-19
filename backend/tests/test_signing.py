from datetime import UTC, datetime, timedelta

import pytest

from app.signing import sign, verify

NOW = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)
TRIAL = {
    "code": "x = 1",
    "language": "python",
    "charges": {"charges": []},
    "defence": None,
    "verdict": {"verdict": "not_guilty"},
}


def test_a_signed_trial_verifies():
    token = sign(TRIAL, "secret", NOW)
    assert verify(token, TRIAL, "secret", NOW)


def test_any_change_breaks_it():
    token = sign(TRIAL, "secret", NOW)
    assert not verify(token, {**TRIAL, "code": "x = 2"}, "secret", NOW)
    assert not verify(token, {**TRIAL, "verdict": {"verdict": "guilty"}}, "secret", NOW)
    assert not verify(token, TRIAL, "other", NOW)


def test_key_order_does_not_matter():
    token = sign(TRIAL, "secret", NOW)
    assert verify(token, dict(reversed(list(TRIAL.items()))), "secret", NOW)


def test_expires_after_two_days():
    token = sign(TRIAL, "secret", NOW)
    assert verify(token, TRIAL, "secret", NOW + timedelta(days=2))
    assert not verify(token, TRIAL, "secret", NOW + timedelta(days=3))


@pytest.mark.parametrize(
    "junk", ["", ".", "x.y", "2026-12-19", "2026-12-19.zzz", "é.é", "2026-13-40.abc"]
)
def test_junk_is_refused(junk):
    assert not verify(junk, TRIAL, "secret", NOW)


def test_no_secret_no_signature():
    with pytest.raises(RuntimeError):
        sign(TRIAL, "", NOW)
