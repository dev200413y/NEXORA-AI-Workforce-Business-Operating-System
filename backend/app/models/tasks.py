"""Focused Execution Studio ORM model: tasks, follow-ups, reminders, and Gmail drafts."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.base_helpers import new_id, utc_now


class ActionTask(Base):
    __tablename__ = "action_tasks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    task_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="task"
    )  # task | follow_up | reminder | gmail_draft
    due_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Today")
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending"
    )  # pending | awaiting_approval | done | snoozed
    contact_hint: Mapped[str | None] = mapped_column(String(160), nullable=True)
    email_to: Mapped[str | None] = mapped_column(String(255), nullable=True)
    email_subject: Mapped[str | None] = mapped_column(String(240), nullable=True)
    email_body: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(
        String(24), nullable=False, default="text"
    )  # voice | text | manual
    language_code: Mapped[str] = mapped_column(String(24), nullable=False, default="en-IN")
    provider_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="live_sarvam")
    model_id: Mapped[str] = mapped_column(String(64), nullable=False, default="sarvam-105b")
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    approval_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    raw_prompt: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )
