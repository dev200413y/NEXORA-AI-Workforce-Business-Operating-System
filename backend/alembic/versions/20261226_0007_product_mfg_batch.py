"""Add mfg_date and batch_no columns on products for scanned packet metadata.

Revision ID: 20261226_0007
Revises: 20261226_0006
Create Date: 2026-12-26 16:43:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_0007"
down_revision: str | None = "20261226_0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("products") as batch:
        batch.add_column(sa.Column("mfg_date", sa.String(length=32), nullable=True))
        batch.add_column(sa.Column("batch_no", sa.String(length=64), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("products") as batch:
        batch.drop_column("batch_no")
        batch.drop_column("mfg_date")
