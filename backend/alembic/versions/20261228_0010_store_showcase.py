"""Add store_name, categories_json, and showcase_products_json to store_configs.

Revision ID: 20261228_0010
Revises: 20261227_0009
Create Date: 2026-12-28 22:20:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261228_0010"
down_revision: str | None = "20261227_0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "store_configs",
        sa.Column("store_name", sa.String(length=160), nullable=True),
    )
    op.add_column(
        "store_configs",
        sa.Column(
            "categories_json",
            sa.JSON(),
            nullable=False,
            server_default="[]",
        ),
    )
    op.add_column(
        "store_configs",
        sa.Column(
            "showcase_products_json",
            sa.JSON(),
            nullable=False,
            server_default="[]",
        ),
    )


def downgrade() -> None:
    op.drop_column("store_configs", "showcase_products_json")
    op.drop_column("store_configs", "categories_json")
    op.drop_column("store_configs", "store_name")
