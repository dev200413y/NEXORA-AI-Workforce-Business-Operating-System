"""Phase 6 Finance & Billing API: invoices, arithmetic checks, Sarvam Doc AI, Tier 3 reminders."""

from __future__ import annotations

import uuid
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.adapters.sarvam import SarvamDocumentAIAdapter
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.finance import Invoice, InvoiceItem
from app.models.governance import Approval
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import (
    InvoiceCreate,
    InvoiceOut,
    InvoiceParseOut,
    PaginatedOut,
)

router = APIRouter(prefix="/finance", tags=["finance"])

_ALLOWED_DOC_TYPES = {"application/pdf", "image/png", "image/jpeg", "image/webp"}


def _money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


@router.get("/invoices", response_model=PaginatedOut[InvoiceOut])
def list_invoices(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[InvoiceOut]:
    base = select(Invoice).where(Invoice.workspace_id == ctx.workspace.id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    items = list(
        db.scalars(
            base.options(selectinload(Invoice.items))
            .order_by(Invoice.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    )
    return PaginatedOut[InvoiceOut](
        items=[InvoiceOut.model_validate(inv) for inv in items],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.post("/invoices", response_model=InvoiceOut, status_code=201)
def create_invoice(
    payload: InvoiceCreate,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> InvoiceOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    inv_no = payload.invoice_number.strip().upper()
    existing = db.scalar(
        select(Invoice).where(
            Invoice.workspace_id == ctx.workspace.id,
            Invoice.invoice_number == inv_no,
        )
    )
    if existing:
        raise NexoraError(
            f"Invoice number '{inv_no}' already exists in this workspace.",
            status_code=409,
            code="duplicate_invoice",
        )

    # Server-authoritative arithmetic calculation (never trust client-supplied totals).
    subtotal = Decimal("0.00")
    line_entities: list[InvoiceItem] = []
    for item in payload.items:
        line_total = _money(Decimal(item.quantity) * item.unit_price_inr)
        subtotal += line_total
        line_entities.append(
            InvoiceItem(
                description=item.description.strip(),
                quantity=item.quantity,
                unit_price_inr=_money(item.unit_price_inr),
                line_total_inr=line_total,
            )
        )

    subtotal = _money(subtotal)
    tax_inr = _money(subtotal * payload.tax_rate_pct / Decimal("100"))
    total_inr = _money(subtotal + tax_inr)

    invoice = Invoice(
        workspace_id=ctx.workspace.id,
        invoice_number=inv_no,
        customer_name=payload.customer_name.strip(),
        due_date=payload.due_date.strip() if payload.due_date else None,
        subtotal_inr=subtotal,
        tax_rate_pct=payload.tax_rate_pct,
        tax_inr=tax_inr,
        total_inr=total_inr,
        status="draft",
        source=payload.source,
        notes=payload.notes,
        is_demo=ctx.workspace.is_demo,
        items=line_entities,
    )
    db.add(invoice)
    db.flush()
    repo.record_ledger(
        run_id=f"fin-{uuid.uuid4().hex[:8]}",
        agent_name="finance_billing",
        action="invoice_created_draft",
        permission_tier=2,
        status="verified",
        input_summary=f"Invoice {inv_no} for {invoice.customer_name}",
        result_summary=(
            f"Draft invoice saved with server-verified arithmetic: "
            f"subtotal INR {subtotal}, tax INR {tax_inr}, total INR {total_inr}."
        ),
        result_payload={"invoice_id": invoice.id, "total_inr": float(total_inr)},
        verification_ref=f"db:invoice:{invoice.id}",
    )
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="invoice.created",
        entity_type="invoice",
        entity_id=invoice.id,
        metadata={"invoice_number": inv_no, "total_inr": float(total_inr)},
    )
    db.commit()
    db.refresh(invoice)
    return InvoiceOut.model_validate(invoice)


@router.post("/invoices/{invoice_id}/mark-paid", response_model=InvoiceOut)
def mark_invoice_paid(
    invoice_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> InvoiceOut:
    """Explicit human confirmation only — payment status is never guessed autonomously."""
    repo = WorkspaceRepository(db, ctx.workspace.id)
    invoice = db.scalar(
        select(Invoice)
        .options(selectinload(Invoice.items))
        .where(Invoice.id == invoice_id, Invoice.workspace_id == ctx.workspace.id)
    )
    if not invoice:
        raise NexoraError("Invoice not found.", status_code=404, code="not_found")
    invoice.status = "paid"
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="invoice.marked_paid",
        entity_type="invoice",
        entity_id=invoice.id,
        metadata={"invoice_number": invoice.invoice_number},
    )
    repo.record_ledger(
        run_id=f"fin-paid-{uuid.uuid4().hex[:8]}",
        agent_name="finance_billing",
        action="invoice_marked_paid_manual",
        permission_tier=2,
        status="verified",
        input_summary=f"Manual payment confirmation for {invoice.invoice_number}",
        result_summary=f"Invoice {invoice.invoice_number} marked paid by user confirmation.",
        result_payload={"invoice_id": invoice.id},
        verification_ref=f"db:invoice:{invoice.id}:paid",
    )
    db.commit()
    db.refresh(invoice)
    return InvoiceOut.model_validate(invoice)


@router.post("/invoices/{invoice_id}/queue-reminder", response_model=dict[str, str])
def queue_payment_reminder(
    invoice_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Queue a Tier 3 payment reminder in the Approval Inbox (never sends externally)."""
    repo = WorkspaceRepository(db, ctx.workspace.id)
    invoice = db.scalar(
        select(Invoice).where(Invoice.id == invoice_id, Invoice.workspace_id == ctx.workspace.id)
    )
    if not invoice:
        raise NexoraError("Invoice not found.", status_code=404, code="not_found")
    if invoice.status == "paid":
        raise NexoraError("Invoice is already paid.", status_code=409, code="already_paid")

    approval = Approval(
        workspace_id=ctx.workspace.id,
        action_type="send_payment_reminder",
        permission_tier=3,
        title=f"Send payment reminder: {invoice.invoice_number} ({invoice.customer_name})",
        summary=(
            f"Draft reminder for INR {invoice.total_inr} "
            f"(due: {invoice.due_date or 'unspecified'}). Blocked until explicit human approval."
        ),
        payload_json={
            "invoice_id": invoice.id,
            "invoice_number": invoice.invoice_number,
            "total_inr": float(invoice.total_inr),
            "delivery_mode": "blocked_pending_approval",
        },
        status="awaiting_approval",
        requested_by_agent="finance_billing",
    )
    db.add(approval)
    db.flush()
    repo.record_ledger(
        run_id=f"fin-rem-{uuid.uuid4().hex[:8]}",
        agent_name="governance_gate",
        action="queue_payment_reminder",
        permission_tier=3,
        status="awaiting_approval",
        input_summary=invoice.invoice_number,
        result_summary="Payment reminder queued in Approval Inbox — external send blocked.",
        result_payload={"invoice_id": invoice.id, "approval_id": approval.id},
        verification_ref=f"approval:{approval.id}",
    )
    db.commit()
    return {"approval_id": approval.id, "status": "awaiting_approval"}


@router.post("/parse-invoice", response_model=InvoiceParseOut)
async def parse_invoice_document(
    file: UploadFile = File(...),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> InvoiceParseOut:
    """Extract draft fields from an uploaded invoice PDF/image via Sarvam Document AI."""
    content_type = file.content_type or "application/pdf"
    if content_type not in _ALLOWED_DOC_TYPES:
        raise NexoraError(
            f"Unsupported file type '{content_type}'. Allowed: PDF, PNG, JPEG, WebP.",
            status_code=400,
            code="unsupported_file_type",
        )
    file_bytes = await file.read()
    adapter = SarvamDocumentAIAdapter(get_settings())
    result = adapter.extract_invoice(
        file_bytes=file_bytes,
        filename=file.filename or "invoice.pdf",
        content_type=content_type,
    )
    WorkspaceRepository(db, ctx.workspace.id).record_audit(
        actor_user_id=ctx.user.id,
        event_type="invoice.document_parsed",
        entity_type="document",
        entity_id=str(result.get("job_id") or "unknown"),
        metadata={"model": result.get("model"), "status": result.get("status")},
    )
    db.commit()
    return InvoiceParseOut(**result)
