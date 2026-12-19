"""Postgres access.

Run `python -m app.db` to create the tables, or `python -m app.db .env.production` to create them in
the database named in that file.
"""

import sys
import time
from pathlib import Path
from typing import Any
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb
from pydantic import BaseModel

SCHEMA = Path(__file__).parent.parent / "schema.sql"


class Case(BaseModel):
    """A shared case file: the code and everything the court said about it."""

    id: UUID
    language: str
    verdict: str
    headline: str
    result: dict[str, Any]


def save_case(
    db: psycopg.Connection, language: str, verdict: str, headline: str, result: dict
) -> UUID:
    sql = "insert into cases (language, verdict, headline, result) values (%s, %s, %s, %s) returning id"
    row = db.execute(
        sql,
        [language, verdict, headline, Jsonb(result)],
    ).fetchone()
    return row[0]


def get_case(db: psycopg.Connection, case_id: UUID) -> Case | None:
    row = db.execute(
        "select language, verdict, headline, result from cases where id = %s", [case_id]
    ).fetchone()
    return (
        Case(id=case_id, language=row[0], verdict=row[1], headline=row[2], result=row[3])
        if row
        else None
    )


def migrate(database_url: str, wait_seconds: int = 0) -> None:
    deadline = time.monotonic() + wait_seconds
    while True:
        try:
            with psycopg.connect(database_url, connect_timeout=5) as db:
                db.execute(SCHEMA.read_text(encoding="utf-8"))
            return
        except psycopg.OperationalError:
            if time.monotonic() > deadline:
                raise
            time.sleep(1)


if __name__ == "__main__":
    from app.config import Settings

    env_file = sys.argv[1] if len(sys.argv) > 1 else ".env"
    if not Path(env_file).exists():
        sys.exit(f"There is no {env_file} in this folder")
    url = Settings(_env_file=env_file).database_url
    if not url:
        sys.exit(f"DATABASE_URL is missing from {env_file}")
    migrate(url, wait_seconds=60)
    print("Database ready")
