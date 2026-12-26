"""Phase 4-5 schema: brand_profiles, content_packs, and voice_interactions.

Revision ID: 20261226_0003
Revises: 20261225_0002
Create Date: 2026-12-26 11:37:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_0003"
down_revision: str | None = "20261225_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "brand_profiles",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "workspace_id",
            sa.String(length=36),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("audience", sa.String(length=240), nullable=False, server_default=""),
        sa.Column(
            "tone",
            sa.String(length=160),
            nullable=False,
            server_default="clear, practical",
        ),
        sa.Column("terminology", sa.Text(), nullable=False, server_default=""),
        sa.Column("prohibited_claims", sa.Text(), nullable=False, server_default=""),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_brand_profiles_workspace_id", "brand_profiles", ["workspace_id"])

    op.create_table(
        "content_packs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "workspace_id",
            sa.String(length=36),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "brand_profile_id",
            sa.String(length=36),
            sa.ForeignKey("brand_profiles.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_by_user_id",
            sa.String(length=36),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("topic", sa.String(length=240), nullable=False),
        sa.Column("objective", sa.String(length=200), nullable=False, server_default="awareness"),
        sa.Column("language", sa.String(length=40), nullable=False, server_default="English"),
        sa.Column(
            "provider_mode",
            sa.String(length=40),
            nullable=False,
            server_default="live_sarvam",
        ),
        sa.Column("model_id", sa.String(length=80), nullable=False, server_default="sarvam-105b"),
        sa.Column("variants_json", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=40), nullable=False, server_default="draft"),
        sa.Column("approval_id", sa.String(length=36), nullable=True),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_content_packs_workspace_id", "content_packs", ["workspace_id"])

    op.create_table(
        "voice_interactions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "workspace_id",
            sa.String(length=36),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.String(length=36),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("direction", sa.String(length=32), nullable=False, server_default="voice_ask"),
        sa.Column("language_code", sa.String(length=24), nullable=False, server_default="unknown"),
        sa.Column("transcript", sa.Text(), nullable=False, server_default=""),
        sa.Column("reply_text", sa.Text(), nullable=False, server_default=""),
        sa.Column("stt_model", sa.String(length=64), nullable=False, server_default="saaras:v4"),
        sa.Column("tts_model", sa.String(length=64), nullable=True),
        sa.Column("agent_run_id", sa.String(length=36), nullable=True),
        sa.Column("status", sa.String(length=40), nullable=False, server_default="verified"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_voice_interactions_workspace_id", "voice_interactions", ["workspace_id"])


def downgrade() -> None:
    op.drop_table("voice_interactions")
    op.drop_table("content_packs")
    op.drop_table("brand_profiles")
