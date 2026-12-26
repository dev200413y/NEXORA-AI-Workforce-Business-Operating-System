"""Add kirana expiry_date on products and storefront hours/phone/city on workspaces.

Revision ID: 20261226_0006
Revises: 20261226_0005
Create Date: 2026-12-26 16:40:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_0006"
down_revision: str | None = "20261226_0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("workspaces") as batch:
        batch.add_column(sa.Column("shop_hours", sa.String(length=120), nullable=True))
        batch.add_column(sa.Column("shop_phone", sa.String(length=40), nullable=True))
        batch.add_column(sa.Column("shop_city", sa.String(length=120), nullable=True))

    with op.batch_alter_table("products") as batch:
        batch.add_column(sa.Column("expiry_date", sa.String(length=32), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("products") as batch:
        batch.drop_column("expiry_date")

    with op.batch_alter_table("workspaces") as batch:
        batch.drop_column("shop_city")
        batch.drop_column("shop_phone")
        batch.drop_column("shop_hours")
