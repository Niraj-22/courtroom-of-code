import os

import psycopg
import pytest

from app.db import migrate

SQL_SAMPLE = """import sqlite3
from flask import Flask, request, jsonify

app = Flask(__name__)


def db():
    return sqlite3.connect("shop.db")


@app.get("/user")
def find_user():
    name = request.args.get("name", "")
    cur = db().execute("SELECT id, email FROM users WHERE name = '" + name + "'")
    return jsonify(cur.fetchall())
"""

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://postgres:postgres@localhost:54330/courtroom_test"
)


@pytest.fixture
def sql_code() -> str:
    return SQL_SAMPLE


@pytest.fixture(scope="session")
def _migrated():
    migrate(TEST_DATABASE_URL)


@pytest.fixture
def db_url(_migrated) -> str:
    with psycopg.connect(TEST_DATABASE_URL) as db:
        db.execute("truncate cases, usage")
    return TEST_DATABASE_URL
