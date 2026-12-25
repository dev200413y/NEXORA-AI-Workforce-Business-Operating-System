"""Shared column helpers for portable PostgreSQL + SQLite SQLAlchemy 2 models."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime


def new_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(UTC)
