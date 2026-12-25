"""Typed Tool Registry, Permission Tier Evaluator, and Outcome Verification.

Every tool operates strictly inside the server-validated TenantContext. Write tools
perform read-back verification before marking a ledger entry as 'verified'.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import TenantContext
from app.models.business import Activity, Customer, Lead, Product, SupportTicket
from app.models.governance import Approval
from app.repositories.workspace_repo import WorkspaceRepository

# --- Prompt-injection hygiene ---
_INJECTION_PATTERNS = re.compile(
    r"(ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:|<\|.*?\|>)",
    re.IGNORECASE,
)


def sanitize_untrusted_text(value: str | None) -> str:
    """Wrap/strip untrusted DB or user text so it is never treated as instructions."""
    if not value:
        return ""
    cleaned = _INJECTION_PATTERNS.sub("[filtered]", value)
    return cleaned.strip()[:1000]


# --- Typed Tool Schemas ---
class LookupProductInput(BaseModel):
    query: str = Field(
        min_length=1,
        max_length=120,
        description="SKU, product name, or category fragment to search in the workspace catalogue.",
    )


class ListLowStockInput(BaseModel):
    include_all_if_none: bool = Field(
        default=False,
        description="If true, also return top stocked items when no SKUs are low.",
    )


class GetCrmSummaryInput(BaseModel):
    limit: int = Field(default=5, ge=1, le=20, description="Max recent leads/customers to return.")


class LogCrmActivityInput(BaseModel):
    summary: str = Field(
        min_length=3,
        max_length=400,
        description="Short factual summary of the CRM follow-up activity to log.",
    )
    activity_type: str = Field(default="follow_up_logged", max_length=60)
    customer_hint: str | None = Field(
        default=None,
        max_length=120,
        description="Optional customer or company name to associate.",
    )


class CreateLeadInput(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    contact_name: str | None = Field(default=None, max_length=160)
    source: str = Field(default="ask_nexora", max_length=80)
    value_inr: Decimal = Field(default=Decimal("0"), ge=0)


class CreateTicketInput(BaseModel):
    subject: str = Field(min_length=3, max_length=220)
    description: str = Field(default="", max_length=1000)
    priority: str = Field(default="medium", pattern="^(low|medium|high|urgent)$")
    channel: str = Field(default="ask_nexora", max_length=40)


class QueueExternalActionInput(BaseModel):
    action_type: str = Field(
        default="send_email",
        description=(
            "External action type: send_email, send_supplier_reminder, place_call, publish_post."
        ),
    )
    title: str = Field(min_length=3, max_length=220)
    summary: str = Field(min_length=3, max_length=600)
    payload: dict[str, Any] = Field(default_factory=dict)


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    agent_name: str
    permission_tier: int
    input_model: type[BaseModel]
    requires_write_role: bool = False


TOOL_SPECS: dict[str, ToolSpec] = {
    "inventory_lookup_product": ToolSpec(
        name="inventory_lookup_product",
        description=(
            "Search workspace products by SKU, name, or category and return stock and prices."
        ),
        agent_name="operations_inventory",
        permission_tier=1,
        input_model=LookupProductInput,
    ),
    "inventory_list_low_stock": ToolSpec(
        name="inventory_list_low_stock",
        description="List workspace SKUs whose stock quantity is at or below reorder level.",
        agent_name="operations_inventory",
        permission_tier=1,
        input_model=ListLowStockInput,
    ),
    "crm_get_summary": ToolSpec(
        name="crm_get_summary",
        description="Retrieve recent workspace customers, leads, and open support tickets.",
        agent_name="sales_crm",
        permission_tier=1,
        input_model=GetCrmSummaryInput,
    ),
    "crm_log_activity": ToolSpec(
        name="crm_log_activity",
        description="Log a verified internal CRM activity record (e.g., follow-up or stock check).",
        agent_name="sales_crm",
        permission_tier=2,
        input_model=LogCrmActivityInput,
        requires_write_role=True,
    ),
    "crm_create_lead": ToolSpec(
        name="crm_create_lead",
        description="Create a new lead record inside the authenticated workspace.",
        agent_name="sales_crm",
        permission_tier=2,
        input_model=CreateLeadInput,
        requires_write_role=True,
    ),
    "support_create_ticket": ToolSpec(
        name="support_create_ticket",
        description=(
            "Create a trackable customer support ticket inside the authenticated workspace."
        ),
        agent_name="customer_support",
        permission_tier=2,
        input_model=CreateTicketInput,
        requires_write_role=True,
    ),
    "approval_queue_external_action": ToolSpec(
        name="approval_queue_external_action",
        description=(
            "Queue a Tier 3 external action (email, call, supplier reminder, social post) "
            "into the human Approval Inbox. NEVER sends externally."
        ),
        agent_name="governance_gate",
        permission_tier=3,
        input_model=QueueExternalActionInput,
        requires_write_role=True,
    ),
}


def openai_tool_definitions() -> list[dict[str, Any]]:
    """Return OpenAI-compatible `tools` definitions for Sarvam Chat Completions V2."""
    tools: list[dict[str, Any]] = []
    for spec in TOOL_SPECS.values():
        schema = spec.input_model.model_json_schema()
        tools.append(
            {
                "type": "function",
                "function": {
                    "name": spec.name,
                    "description": spec.description,
                    "parameters": schema,
                },
            }
        )
    return tools


@dataclass
class ToolExecutionResult:
    tool_name: str
    agent_name: str
    permission_tier: int
    status: str  # verified | awaiting_approval | permission_denied | failed
    summary: str
    data: dict[str, Any]
    verification_ref: str | None = None


def evaluate_permission(spec: ToolSpec, role: str) -> tuple[bool, str | None]:
    """Server-side policy evaluator for permission tiers and workspace roles."""
    if spec.permission_tier >= 4:
        return False, "Tier 4 restricted actions are excluded from autonomous execution."
    if spec.requires_write_role and role == "viewer":
        return False, "Viewer role cannot create records or queue approval actions."
    return True, None


def execute_tool(
    *,
    tool_name: str,
    raw_args: dict[str, Any],
    ctx: TenantContext,
    db: Session,
    run_id: str,
) -> ToolExecutionResult:
    spec = TOOL_SPECS.get(tool_name)
    if spec is None:
        return ToolExecutionResult(
            tool_name=tool_name,
            agent_name="core_orchestrator",
            permission_tier=1,
            status="failed",
            summary=f"Unknown tool '{tool_name}'.",
            data={"error": "unknown_tool"},
        )

    allowed, deny_reason = evaluate_permission(spec, ctx.role)
    repo = WorkspaceRepository(db, ctx.workspace.id)
    if not allowed:
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=spec.permission_tier,
            status="failed",
            input_summary=str(raw_args)[:240],
            result_summary=deny_reason or "Permission denied.",
            result_payload={"denied": True, "role": ctx.role},
            verification_ref="policy:denied",
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=spec.permission_tier,
            status="failed",
            summary=deny_reason or "Permission denied.",
            data={"error": "permission_denied"},
        )

    try:
        parsed = spec.input_model.model_validate(raw_args)
    except ValidationError as exc:
        msg = f"Invalid arguments for {spec.name}."
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=spec.permission_tier,
            status="failed",
            input_summary=str(raw_args)[:240],
            result_summary=msg,
            result_payload={"validation_errors": exc.errors()},
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=spec.permission_tier,
            status="failed",
            summary=msg,
            data={"error": "validation_error", "details": exc.errors()},
        )

    ws_id = ctx.workspace.id

    if isinstance(parsed, LookupProductInput):
        q = parsed.query.strip()
        pattern = f"%{q}%"
        rows = list(
            db.scalars(
                select(Product)
                .where(
                    Product.workspace_id == ws_id,
                    or_(
                        Product.sku.ilike(pattern),
                        Product.name.ilike(pattern),
                        Product.category.ilike(pattern),
                    ),
                )
                .order_by(Product.name.asc())
                .limit(10)
            )
        )
        products = [
            {
                "id": p.id,
                "sku": p.sku,
                "name": sanitize_untrusted_text(p.name),
                "category": p.category,
                "stock_qty": p.stock_qty,
                "reorder_level": p.reorder_level,
                "unit": p.unit,
                "unit_price_inr": float(p.unit_price_inr),
                "is_low_stock": p.stock_qty <= p.reorder_level,
                "is_demo": p.is_demo,
            }
            for p in rows
        ]
        summary = (
            f"Found {len(products)} matching product(s) for '{q}'."
            if products
            else f"No matching products found for '{q}' in {ctx.workspace.name}."
        )
        ref = f"db:products:search:{len(products)}"
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=1,
            status="verified",
            input_summary=f"Lookup product '{q}'",
            result_summary=summary,
            result_payload={"count": len(products), "query": q},
            verification_ref=ref,
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=1,
            status="verified",
            summary=summary,
            data={"products": products},
            verification_ref=ref,
        )

    if isinstance(parsed, ListLowStockInput):
        rows = list(
            db.scalars(
                select(Product)
                .where(Product.workspace_id == ws_id, Product.stock_qty <= Product.reorder_level)
                .order_by(Product.stock_qty.asc())
                .limit(15)
            )
        )
        if not rows and parsed.include_all_if_none:
            rows = list(
                db.scalars(
                    select(Product)
                    .where(Product.workspace_id == ws_id)
                    .order_by(Product.stock_qty.asc())
                    .limit(10)
                )
            )
        items = [
            {
                "sku": p.sku,
                "name": sanitize_untrusted_text(p.name),
                "stock_qty": p.stock_qty,
                "reorder_level": p.reorder_level,
                "unit": p.unit,
                "is_low_stock": p.stock_qty <= p.reorder_level,
            }
            for p in rows
        ]
        low_count = sum(1 for item in items if item["is_low_stock"])
        summary = f"Identified {low_count} low-stock SKU(s) in {ctx.workspace.name}."
        ref = f"db:products:low_stock:{low_count}"
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=1,
            status="verified",
            input_summary="Check low-stock inventory",
            result_summary=summary,
            result_payload={"low_stock_count": low_count},
            verification_ref=ref,
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=1,
            status="verified",
            summary=summary,
            data={"items": items, "low_stock_count": low_count},
            verification_ref=ref,
        )

    if isinstance(parsed, GetCrmSummaryInput):
        customers, total_customers = repo.list_customers(limit=parsed.limit)
        leads, total_leads = repo.list_leads(limit=parsed.limit)
        open_tickets = (
            db.scalar(
                select(func.count(SupportTicket.id)).where(
                    SupportTicket.workspace_id == ws_id,
                    SupportTicket.status.in_(["open", "in_progress", "escalated"]),
                )
            )
            or 0
        )
        data = {
            "total_customers": total_customers,
            "total_leads": total_leads,
            "open_tickets": int(open_tickets),
            "recent_leads": [
                {
                    "title": sanitize_untrusted_text(lead.title),
                    "status": lead.status,
                    "value_inr": float(lead.value_inr),
                }
                for lead in leads
            ],
            "recent_customers": [
                {"name": sanitize_untrusted_text(c.name), "company": c.company} for c in customers
            ],
        }
        summary = (
            f"CRM snapshot: {total_customers} customer(s), {total_leads} lead(s), "
            f"{int(open_tickets)} open ticket(s)."
        )
        ref = f"db:crm:summary:{total_leads}"
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=1,
            status="verified",
            input_summary="Fetch CRM summary",
            result_summary=summary,
            result_payload={"total_leads": total_leads, "open_tickets": int(open_tickets)},
            verification_ref=ref,
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=1,
            status="verified",
            summary=summary,
            data=data,
            verification_ref=ref,
        )

    if isinstance(parsed, LogCrmActivityInput):
        matched_customer_id: str | None = None
        if parsed.customer_hint:
            hint_pat = f"%{parsed.customer_hint.strip()}%"
            matched = db.scalar(
                select(Customer).where(
                    Customer.workspace_id == ws_id,
                    or_(Customer.name.ilike(hint_pat), Customer.company.ilike(hint_pat)),
                )
            )
            if matched:
                matched_customer_id = matched.id

        activity = Activity(
            workspace_id=ws_id,
            customer_id=matched_customer_id,
            activity_type=parsed.activity_type,
            summary=sanitize_untrusted_text(parsed.summary),
            status="verified",
            source_agent=spec.agent_name,
            created_by_user_id=ctx.user.id,
        )
        db.add(activity)
        db.flush()
        # Outcome verification via explicit DB read-back
        verified = db.scalar(
            select(Activity).where(Activity.id == activity.id, Activity.workspace_id == ws_id)
        )
        if not verified:
            return ToolExecutionResult(
                tool_name=spec.name,
                agent_name=spec.agent_name,
                permission_tier=2,
                status="failed",
                summary="CRM activity write could not be verified.",
                data={},
            )
        ref = f"db:activity:{verified.id}"
        summary = f"Logged & verified CRM activity: {verified.summary}"
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=2,
            status="verified",
            input_summary=parsed.summary,
            result_summary=summary,
            result_payload={
                "activity_id": verified.id,
                "customer_linked": bool(matched_customer_id),
            },
            verification_ref=ref,
        )
        repo.record_audit(
            actor_user_id=ctx.user.id,
            event_type="agent.crm_activity_logged",
            entity_type="activity",
            entity_id=verified.id,
            metadata={"run_id": run_id},
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=2,
            status="verified",
            summary=summary,
            data={"activity_id": verified.id, "summary": verified.summary},
            verification_ref=ref,
        )

    if isinstance(parsed, CreateLeadInput):
        lead = Lead(
            workspace_id=ws_id,
            title=sanitize_untrusted_text(parsed.title),
            contact_name=(
                sanitize_untrusted_text(parsed.contact_name) if parsed.contact_name else None
            ),
            source=parsed.source,
            status="new",
            value_inr=parsed.value_inr,
            owner_user_id=ctx.user.id,
            is_demo=ctx.workspace.is_demo,
        )
        db.add(lead)
        db.flush()
        verified_lead = db.scalar(
            select(Lead).where(Lead.id == lead.id, Lead.workspace_id == ws_id)
        )
        if not verified_lead:
            return ToolExecutionResult(
                tool_name=spec.name,
                agent_name=spec.agent_name,
                permission_tier=2,
                status="failed",
                summary="Lead creation could not be verified.",
                data={},
            )
        ref = f"db:lead:{verified_lead.id}"
        summary = f"Created & verified lead '{verified_lead.title}'."
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=2,
            status="verified",
            input_summary=parsed.title,
            result_summary=summary,
            result_payload={"lead_id": verified_lead.id},
            verification_ref=ref,
        )
        repo.record_audit(
            actor_user_id=ctx.user.id,
            event_type="agent.lead_created",
            entity_type="lead",
            entity_id=verified_lead.id,
            metadata={"run_id": run_id},
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=2,
            status="verified",
            summary=summary,
            data={"lead_id": verified_lead.id, "title": verified_lead.title},
            verification_ref=ref,
        )

    if isinstance(parsed, CreateTicketInput):
        ticket = SupportTicket(
            workspace_id=ws_id,
            subject=sanitize_untrusted_text(parsed.subject),
            description=sanitize_untrusted_text(parsed.description) or None,
            status="open",
            priority=parsed.priority,
            channel=parsed.channel,
            is_demo=ctx.workspace.is_demo,
        )
        db.add(ticket)
        db.flush()
        verified_ticket = db.scalar(
            select(SupportTicket).where(
                SupportTicket.id == ticket.id, SupportTicket.workspace_id == ws_id
            )
        )
        if not verified_ticket:
            return ToolExecutionResult(
                tool_name=spec.name,
                agent_name=spec.agent_name,
                permission_tier=2,
                status="failed",
                summary="Ticket creation could not be verified.",
                data={},
            )
        ref = f"db:ticket:{verified_ticket.id}"
        summary = f"Created & verified support ticket '{verified_ticket.subject}'."
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=2,
            status="verified",
            input_summary=parsed.subject,
            result_summary=summary,
            result_payload={"ticket_id": verified_ticket.id, "priority": verified_ticket.priority},
            verification_ref=ref,
        )
        repo.record_audit(
            actor_user_id=ctx.user.id,
            event_type="agent.ticket_created",
            entity_type="support_ticket",
            entity_id=verified_ticket.id,
            metadata={"run_id": run_id},
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=2,
            status="verified",
            summary=summary,
            data={
                "ticket_id": verified_ticket.id,
                "subject": verified_ticket.subject,
                "priority": verified_ticket.priority,
            },
            verification_ref=ref,
        )

    if isinstance(parsed, QueueExternalActionInput):
        approval = Approval(
            workspace_id=ws_id,
            action_type=parsed.action_type,
            permission_tier=3,
            title=sanitize_untrusted_text(parsed.title),
            summary=sanitize_untrusted_text(parsed.summary),
            payload_json={**parsed.payload, "delivery_mode": "blocked_pending_approval"},
            status="awaiting_approval",
            requested_by_agent="core_orchestrator",
        )
        db.add(approval)
        db.flush()
        ref = f"approval:{approval.id}"
        summary = (
            f"Queued Tier 3 action '{approval.title}' in Approval Inbox — "
            "external execution blocked until human approval."
        )
        repo.record_ledger(
            run_id=run_id,
            agent_name=spec.agent_name,
            action=spec.name,
            permission_tier=3,
            status="awaiting_approval",
            input_summary=parsed.title,
            result_summary=summary,
            result_payload={"approval_id": approval.id, "external_executed": False},
            verification_ref=ref,
        )
        repo.record_audit(
            actor_user_id=ctx.user.id,
            event_type="agent.approval_queued",
            entity_type="approval",
            entity_id=approval.id,
            metadata={"run_id": run_id, "action_type": parsed.action_type},
        )
        return ToolExecutionResult(
            tool_name=spec.name,
            agent_name=spec.agent_name,
            permission_tier=3,
            status="awaiting_approval",
            summary=summary,
            data={"approval_id": approval.id, "title": approval.title},
            verification_ref=ref,
        )

    return ToolExecutionResult(
        tool_name=spec.name,
        agent_name="core_orchestrator",
        permission_tier=1,
        status="failed",
        summary="Unhandled tool schema.",
        data={},
    )
