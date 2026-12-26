"""Add action_tasks table for focused task, follow-up, reminder, and Gmail draft execution.

Revision ID: 20261226_0005
Revises: 20261226_0004
Create Date: 2026-12-26 12:55:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_0005"
down_revision: str | None = "20261226_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "action_tasks",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "workspace_id",
            sa.String(length=36),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "created_by_user_id",
            sa.String(length=36),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("title", sa.String(length=220), nullable=False),
        sa.Column("task_type", sa.String(length=32), nullable=False, server_default="task"),
        sa.Column("due_label", sa.String(length=80), nullable=False, server_default="Today"),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("priority", sa.String(length=16), nullable=False, server_default="medium"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="pending"),
        sa.Column("contact_hint", sa.String(length=160), nullable=True),
        sa.Column("email_to", sa.String(length=255), nullable=True),
        sa.Column("email_subject", sa.String(length=240), nullable=True),
        sa.Column("email_body", sa.Text(), nullable=True),
        sa.Column("source", sa.String(length=24), nullable=False, server_default="text"),
        sa.Column("language_code", sa.String(length=24), nullable=False, server_default="en-IN"),
        sa.Column(
            "provider_mode",
            sa.String(length=32),
            nullable=False,
            server_default="live_sarvam",
        ),
        sa.Column("model_id", sa.String(length=64), nullable=False, server_default="sarvam-105b"),
        sa.Column("latency_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("approval_id", sa.String(length=36), nullable=True),
        sa.Column("raw_prompt", sa.Text(), nullable=False, server_default=""),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_action_tasks_workspace_id", "action_tasks", ["workspace_id"])
    op.create_index("ix_action_tasks_status", "action_tasks", ["status"])


def downgrade() -> None:
    op.drop_table("action_tasks")
