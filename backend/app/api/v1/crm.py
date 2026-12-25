"""Tenant-scoped CRM & Sales endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.models.business import Activity, Lead
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import (
    ActivityOut,
    CustomerOut,
    LeadCreate,
    LeadOut,
    PaginatedOut,
    TicketOut,
)

router = APIRouter(prefix="/crm", tags=["crm"])


@router.get("/customers", response_model=PaginatedOut[CustomerOut])
def list_customers(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[CustomerOut]:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    items, total = repo.list_customers(limit=limit, offset=offset)
    return PaginatedOut[CustomerOut](
        items=[CustomerOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/leads", response_model=PaginatedOut[LeadOut])
def list_leads(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[LeadOut]:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    items, total = repo.list_leads(limit=limit, offset=offset)
    return PaginatedOut[LeadOut](
        items=[LeadOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("/leads", response_model=LeadOut, status_code=201)
def create_lead(
    payload: LeadCreate,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> LeadOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    lead = Lead(
        workspace_id=ctx.workspace.id,
        title=payload.title.strip(),
        contact_name=payload.contact_name.strip() if payload.contact_name else None,
        contact_email=str(payload.contact_email).lower() if payload.contact_email else None,
        source=payload.source.strip(),
        status="new",
        value_inr=payload.value_inr,
        owner_user_id=ctx.user.id,
        notes=payload.notes,
        is_demo=ctx.workspace.is_demo,
    )
    db.add(lead)
    db.flush()
    db.add(
        Activity(
            workspace_id=ctx.workspace.id,
            lead_id=lead.id,
            activity_type="lead_created",
            summary=f"Lead created: {lead.title}",
            status="verified",
            source_agent="user_ui",
            created_by_user_id=ctx.user.id,
        )
    )
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="lead.created",
        entity_type="lead",
        entity_id=lead.id,
        metadata={"source": lead.source},
    )
    db.commit()
    db.refresh(lead)
    return LeadOut.model_validate(lead)


@router.get("/tickets", response_model=PaginatedOut[TicketOut])
def list_tickets(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[TicketOut]:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    items, total = repo.list_tickets(limit=limit, offset=offset)
    return PaginatedOut[TicketOut](
        items=[TicketOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/activities", response_model=PaginatedOut[ActivityOut])
def list_activities(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[ActivityOut]:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    items, total = repo.list_activities(limit=limit, offset=offset)
    return PaginatedOut[ActivityOut](
        items=[ActivityOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )
