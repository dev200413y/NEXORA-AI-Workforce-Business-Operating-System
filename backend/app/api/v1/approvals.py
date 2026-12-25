"""Tenant-scoped Approval Inbox endpoints with role enforcement."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context, require_roles
from app.core.errors import NexoraError
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import ApprovalDecisionRequest, ApprovalOut, PaginatedOut

router = APIRouter(prefix="/approvals", tags=["approvals"])


@router.get("", response_model=PaginatedOut[ApprovalOut])
def list_approvals(
    status: str | None = Query(default=None, max_length=40),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[ApprovalOut]:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    items, total = repo.list_approvals(status=status, limit=limit, offset=offset)
    return PaginatedOut[ApprovalOut](
        items=[ApprovalOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


def _decide(
    *,
    approval_id: str,
    decision: str,
    note: str | None,
    ctx: TenantContext,
    db: Session,
) -> ApprovalOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    approval = repo.get_approval(approval_id)
    if not approval:
        raise NexoraError("Approval request not found.", status_code=404, code="not_found")
    if approval.status != "awaiting_approval":
        raise NexoraError(
            f"Approval is already finalized with status '{approval.status}'.",
            status_code=409,
            code="approval_already_decided",
        )

    approval.status = decision
    approval.reviewed_by_user_id = ctx.user.id
    approval.reviewed_at = datetime.now(UTC)
    approval.resolution_note = note.strip() if note else None

    result_summary = (
        "Approved by human reviewer. External provider dispatch remains gated until connected."
        if decision == "approved"
        else "Rejected by human reviewer. External action cancelled."
    )
    repo.record_ledger(
        run_id=f"approval-{uuid.uuid4().hex[:8]}",
        agent_name="governance_gate",
        action=f"approval.{decision}",
        permission_tier=approval.permission_tier,
        status="verified",
        input_summary=approval.title,
        result_summary=result_summary,
        result_payload={
            "approval_id": approval.id,
            "action_type": approval.action_type,
            "external_executed": False,
        },
        verification_ref=f"approval:{approval.id}:{decision}",
    )
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type=f"approval.{decision}",
        entity_type="approval",
        entity_id=approval.id,
        metadata={"note": approval.resolution_note},
    )
    db.commit()
    db.refresh(approval)
    return ApprovalOut.model_validate(approval)


@router.post("/{approval_id}/approve", response_model=ApprovalOut)
def approve_action(
    approval_id: str,
    payload: ApprovalDecisionRequest | None = None,
    ctx: TenantContext = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> ApprovalOut:
    return _decide(
        approval_id=approval_id,
        decision="approved",
        note=payload.note if payload else None,
        ctx=ctx,
        db=db,
    )


@router.post("/{approval_id}/reject", response_model=ApprovalOut)
def reject_action(
    approval_id: str,
    payload: ApprovalDecisionRequest | None = None,
    ctx: TenantContext = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> ApprovalOut:
    return _decide(
        approval_id=approval_id,
        decision="rejected",
        note=payload.note if payload else None,
        ctx=ctx,
        db=db,
    )
