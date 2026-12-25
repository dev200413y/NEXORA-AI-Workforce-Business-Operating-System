"""Overview dashboard summary and Agent Work Ledger endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.adapters.registry import collect_integration_health
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import (
    ExceptionItem,
    IntegrationHealthOut,
    LedgerOut,
    OverviewCounts,
    OverviewSummaryOut,
    PaginatedOut,
)

router = APIRouter(tags=["overview"])


@router.get("/overview/summary", response_model=OverviewSummaryOut)
def get_overview_summary(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> OverviewSummaryOut:
    settings = get_settings()
    repo = WorkspaceRepository(db, ctx.workspace.id)
    counts_raw = repo.summary_counts()
    ledger_items, _ = repo.list_ledger(limit=8, offset=0)
    integrations = [
        IntegrationHealthOut(
            provider=h.provider,
            display_name=h.display_name,
            category=h.category,
            status=h.status,
            scopes=h.scopes,
            supported_actions=h.supported_actions,
            last_error=h.last_error,
            meta=h.meta,
            checked_at=h.checked_at,
        )
        for h in collect_integration_health(settings)
    ]

    exceptions: list[ExceptionItem] = []
    if counts_raw["pending_approvals"] > 0:
        exceptions.append(
            ExceptionItem(
                id="exc-approvals",
                severity="warning",
                category="Governance",
                title=f"{counts_raw['pending_approvals']} action(s) awaiting approval",
                detail="Tier 3 external actions are blocked until explicitly authorized.",
                href="/approvals",
            )
        )
    if counts_raw["low_stock_products"] > 0:
        exceptions.append(
            ExceptionItem(
                id="exc-low-stock",
                severity="warning",
                category="Inventory",
                title=f"{counts_raw['low_stock_products']} SKU(s) at or below reorder level",
                detail="Review low-stock items before confirming customer orders.",
                href="/inventory?low_stock=1",
            )
        )
    if counts_raw["open_tickets"] > 0:
        exceptions.append(
            ExceptionItem(
                id="exc-open-tickets",
                severity="info",
                category="Support",
                title=f"{counts_raw['open_tickets']} open support ticket(s)",
                detail="Check customer inquiries awaiting follow-up.",
                href="/crm",
            )
        )
    unconfigured = sum(1 for item in integrations if item.status in ("not_configured", "error"))
    if unconfigured > 0:
        exceptions.append(
            ExceptionItem(
                id="exc-integrations",
                severity="info",
                category="Integrations",
                title=f"{unconfigured} provider adapter(s) not configured",
                detail="External credentials are missing. No live calls are simulated.",
                href="/integrations",
            )
        )

    return OverviewSummaryOut(
        workspace_name=ctx.workspace.name,
        workspace_type=ctx.workspace.workspace_type,
        is_demo=ctx.workspace.is_demo,
        database_dialect=settings.database_dialect,
        is_sqlite_fallback=settings.is_sqlite_fallback,
        counts=OverviewCounts(**counts_raw),
        exceptions=exceptions,
        recent_ledger=[LedgerOut.model_validate(item) for item in ledger_items],
        integrations=integrations,
    )


@router.get("/ledger", response_model=PaginatedOut[LedgerOut])
def list_ledger(
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[LedgerOut]:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    items, total = repo.list_ledger(limit=limit, offset=offset)
    return PaginatedOut[LedgerOut](
        items=[LedgerOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )
