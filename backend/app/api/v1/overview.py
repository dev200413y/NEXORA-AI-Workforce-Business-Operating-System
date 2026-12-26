"""Overview dashboard summary and Agent Work Ledger endpoints."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.adapters.registry import collect_integration_health
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import (
    DailyBriefingOut,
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


@router.get("/dashboard/daily-briefing", response_model=DailyBriefingOut)
def get_daily_briefing(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> DailyBriefingOut:
    """Evidence-backed Daily Business Pulse from real workspace records."""
    settings = get_settings()
    repo = WorkspaceRepository(db, ctx.workspace.id)
    counts_raw = repo.summary_counts()
    low_stock, _ = repo.list_products(low_stock_only=True, limit=5)
    integrations = collect_integration_health(settings)

    highlights = [
        f"{counts_raw['total_products']} product(s) tracked; "
        f"{counts_raw['low_stock_products']} low-stock alert(s).",
        f"{counts_raw['total_leads']} active lead(s) across {counts_raw['total_customers']} "
        "customer record(s).",
        f"{counts_raw['open_tickets']} open support ticket(s).",
        f"{counts_raw['pending_approvals']} external action(s) awaiting human approval.",
    ]
    if low_stock:
        skus = ", ".join(p.sku for p in low_stock)
        highlights.append(f"Priority restock SKUs: {skus}.")

    missing_data_notes = [
        f"{h.display_name} is {h.status} — not included in live metrics."
        for h in integrations
        if h.status in ("not_configured", "disconnected", "error")
    ]
    headline = (
        f"{ctx.workspace.name}: {counts_raw['pending_approvals']} approval(s), "
        f"{counts_raw['low_stock_products']} low-stock SKU(s), "
        f"{counts_raw['open_tickets']} open ticket(s)"
    )
    summary_text = (
        f"Daily Business Pulse for {ctx.workspace.name}. "
        f"You have {counts_raw['total_products']} products tracked with "
        f"{counts_raw['low_stock_products']} low-stock alerts, "
        f"{counts_raw['total_leads']} active leads, "
        f"{counts_raw['open_tickets']} open support tickets, and "
        f"{counts_raw['pending_approvals']} actions waiting in the Approval Inbox."
    )
    if missing_data_notes:
        summary_text += f" Note: {len(missing_data_notes)} external connector(s) are not connected."

    return DailyBriefingOut(
        workspace_name=ctx.workspace.name,
        generated_at=datetime.now(UTC),
        headline=headline,
        summary_text=summary_text,
        highlights=highlights,
        missing_data_notes=missing_data_notes,
        counts=OverviewCounts(**counts_raw),
        provider_mode="live_db_evidence",
    )
