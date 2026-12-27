"""Add store_configs and khata_entries tables for glm5.3 Store Builder and Vyapar-Lite.

Revision ID: 20261227_0008
Revises: 20261226_0007
Create Date: 2026-12-27 12:17:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261227_0008"
down_revision: str | None = "20261226_0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "store_configs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "workspace_id",
            sa.String(length=36),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("hero_headline", sa.String(length=160), nullable=False),
        sa.Column("tagline", sa.String(length=280), nullable=False, server_default=""),
        sa.Column("business_type", sa.String(length=80), nullable=False, server_default="retail"),
        sa.Column("primary_color", sa.String(length=24), nullable=False, server_default="#D94E2A"),
        sa.Column("bg_color", sa.String(length=24), nullable=False, server_default="#FFF8F6"),
        sa.Column("accent_color", sa.String(length=24), nullable=False, server_default="#0E7C90"),
        sa.Column(
            "delivery_badge",
            sa.String(length=120),
            nullable=False,
            server_default="Same-day local delivery",
        ),
        sa.Column(
            "cta_label", sa.String(length=60), nullable=False, server_default="Order on WhatsApp"
        ),
        sa.Column("whatsapp_number", sa.String(length=32), nullable=True),
        sa.Column("announcement", sa.String(length=220), nullable=True),
        sa.Column("highlights_json", sa.JSON(), nullable=False),
        sa.Column("faqs_json", sa.JSON(), nullable=False),
        sa.Column("prompt_used", sa.Text(), nullable=False, server_default=""),
        sa.Column("model_id", sa.String(length=64), nullable=False, server_default="glm5.3"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("workspace_id", name="uq_store_config_workspace"),
    )
    op.create_index("ix_store_configs_workspace_id", "store_configs", ["workspace_id"])

    op.create_table(
        "khata_entries",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "workspace_id",
            sa.String(length=36),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("party_name", sa.String(length=160), nullable=False),
        sa.Column("party_phone", sa.String(length=32), nullable=True),
        sa.Column("party_type", sa.String(length=24), nullable=False, server_default="customer"),
        sa.Column("entry_type", sa.String(length=32), nullable=False, server_default="credit_sale"),
        sa.Column("amount_inr", sa.Numeric(12, 2), nullable=False),
        sa.Column("tax_inr", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("note", sa.String(length=300), nullable=True),
        sa.Column(
            "invoice_id",
            sa.String(length=36),
            sa.ForeignKey("invoices.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_khata_entries_workspace_id", "khata_entries", ["workspace_id"])
    op.create_index("ix_khata_entries_party_name", "khata_entries", ["party_name"])


def downgrade() -> None:
    op.drop_index("ix_khata_entries_party_name", table_name="khata_entries")
    op.drop_index("ix_khata_entries_workspace_id", table_name="khata_entries")
    op.drop_table("khata_entries")
    op.drop_index("ix_store_configs_workspace_id", table_name="store_configs")
    op.drop_table("store_configs")
