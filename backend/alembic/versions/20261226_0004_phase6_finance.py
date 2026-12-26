"""Phase 6 schema: invoices and invoice_items.

Revision ID: 20261226_0004
Revises: 20261226_0003
Create Date: 2026-12-26 11:51:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_0004"
down_revision: str | None = "20261226_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "invoices",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "workspace_id",
            sa.String(length=36),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "customer_id",
            sa.String(length=36),
            sa.ForeignKey("customers.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("invoice_number", sa.String(length=64), nullable=False),
        sa.Column("customer_name", sa.String(length=160), nullable=False),
        sa.Column("due_date", sa.String(length=32), nullable=True),
        sa.Column("subtotal_inr", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("tax_rate_pct", sa.Numeric(5, 2), nullable=False, server_default="18"),
        sa.Column("tax_inr", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("total_inr", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="draft"),
        sa.Column("source", sa.String(length=40), nullable=False, server_default="manual"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("workspace_id", "invoice_number", name="uq_workspace_invoice_number"),
    )
    op.create_index("ix_invoices_workspace_id", "invoices", ["workspace_id"])

    op.create_table(
        "invoice_items",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "invoice_id",
            sa.String(length=36),
            sa.ForeignKey("invoices.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("description", sa.String(length=220), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("unit_price_inr", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("line_total_inr", sa.Numeric(12, 2), nullable=False, server_default="0"),
    )
    op.create_index("ix_invoice_items_invoice_id", "invoice_items", ["invoice_id"])


def downgrade() -> None:
    op.drop_table("invoice_items")
    op.drop_table("invoices")
