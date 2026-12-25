"""Pydantic v2 request and response schemas for Phase 1 API routes."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Auth & Tenancy ---
class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    workspace_name: str = Field(min_length=2, max_length=160)
    workspace_type: Literal["personal", "creator", "business", "agency", "enterprise"] = "business"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class DemoLoginRequest(BaseModel):
    account: Literal["retail", "creator"] = "retail"


class SwitchWorkspaceRequest(BaseModel):
    workspace_id: str = Field(min_length=1, max_length=64)


class WorkspaceMembershipOut(BaseModel):
    workspace_id: str
    workspace_name: str
    workspace_slug: str
    workspace_type: str
    is_demo: bool
    role: str


class UserOut(ORMModel):
    id: str
    email: str
    full_name: str
    is_demo: bool


class AuthSessionOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    active_workspace: WorkspaceMembershipOut
    memberships: list[WorkspaceMembershipOut]


class MeOut(BaseModel):
    user: UserOut
    active_workspace: WorkspaceMembershipOut
    memberships: list[WorkspaceMembershipOut]


# --- Products ---
class ProductCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=2, max_length=200)
    category: str = Field(default="General", max_length=100)
    unit_price_inr: Decimal = Field(ge=0)
    stock_qty: int = Field(ge=0)
    reorder_level: int = Field(default=10, ge=0)
    unit: str = Field(default="units", max_length=32)
    supplier_name: str | None = Field(default=None, max_length=160)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    category: str | None = Field(default=None, max_length=100)
    unit_price_inr: Decimal | None = Field(default=None, ge=0)
    stock_qty: int | None = Field(default=None, ge=0)
    reorder_level: int | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, max_length=32)
    supplier_name: str | None = Field(default=None, max_length=160)


class ProductOut(ORMModel):
    id: str
    sku: str
    name: str
    category: str
    unit_price_inr: float
    stock_qty: int
    reorder_level: int
    unit: str
    supplier_name: str | None
    is_demo: bool
    created_at: datetime
    updated_at: datetime


# --- CRM ---
class CustomerOut(ORMModel):
    id: str
    name: str
    email: str | None
    phone: str | None
    company: str | None
    notes: str | None
    is_demo: bool
    created_at: datetime


class LeadCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    contact_name: str | None = Field(default=None, max_length=160)
    contact_email: EmailStr | None = None
    source: str = Field(default="manual", max_length=80)
    value_inr: Decimal = Field(default=Decimal("0"), ge=0)
    notes: str | None = None


class LeadOut(ORMModel):
    id: str
    title: str
    contact_name: str | None
    contact_email: str | None
    source: str
    status: str
    value_inr: float
    notes: str | None
    is_demo: bool
    created_at: datetime


class TicketCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=220)
    description: str | None = Field(default=None, max_length=1500)
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    channel: str = Field(default="web", max_length=40)


class TicketUpdate(BaseModel):
    status: Literal["open", "in_progress", "escalated", "resolved", "closed"] | None = None
    priority: Literal["low", "medium", "high", "urgent"] | None = None


class TicketOut(ORMModel):
    id: str
    subject: str
    description: str | None
    status: str
    priority: str
    channel: str
    is_demo: bool
    created_at: datetime


class ActivityOut(ORMModel):
    id: str
    activity_type: str
    summary: str
    status: str
    source_agent: str | None
    created_at: datetime


# --- Approvals ---
class ApprovalDecisionRequest(BaseModel):
    note: str | None = Field(default=None, max_length=500)


class ApprovalOut(ORMModel):
    id: str
    action_type: str
    permission_tier: int
    title: str
    summary: str
    payload_json: dict[str, Any]
    status: str
    requested_by_agent: str
    reviewed_by_user_id: str | None
    reviewed_at: datetime | None
    resolution_note: str | None
    created_at: datetime


# --- Integrations ---
class IntegrationHealthOut(BaseModel):
    provider: str
    display_name: str
    category: str
    status: str
    scopes: list[str]
    supported_actions: list[str]
    last_error: str | None
    meta: dict[str, Any]
    checked_at: datetime


# --- Ledger ---
class LedgerOut(ORMModel):
    id: str
    run_id: str
    agent_name: str
    action: str
    permission_tier: int
    status: str
    input_summary: str
    result_summary: str
    result_payload_json: dict[str, Any]
    verification_ref: str | None
    created_at: datetime


# --- Overview ---
class OverviewCounts(BaseModel):
    total_products: int
    low_stock_products: int
    total_customers: int
    total_leads: int
    open_tickets: int
    pending_approvals: int


class ExceptionItem(BaseModel):
    id: str
    severity: Literal["warning", "error", "info"]
    category: str
    title: str
    detail: str
    href: str


class OverviewSummaryOut(BaseModel):
    workspace_name: str
    workspace_type: str
    is_demo: bool
    database_dialect: str
    is_sqlite_fallback: bool
    counts: OverviewCounts
    exceptions: list[ExceptionItem]
    recent_ledger: list[LedgerOut]
    integrations: list[IntegrationHealthOut]


class PaginatedOut[T](BaseModel):
    items: list[T]
    total: int
    limit: int
    offset: int


# --- Phase 2-3 Agent Chat & Runs ---
class AgentChatRequest(BaseModel):
    prompt: str = Field(min_length=2, max_length=2000)
    conversation_id: str | None = Field(default=None, max_length=64)
    context_scope: Literal["all", "inventory", "crm", "support"] = "all"


class ConversationOut(ORMModel):
    id: str
    title: str
    context_scope: str
    created_at: datetime
    updated_at: datetime


class MessageOut(ORMModel):
    id: str
    conversation_id: str
    role: str
    content: str
    run_id: str | None
    metadata_json: dict[str, Any]
    created_at: datetime


class ConversationDetailOut(BaseModel):
    conversation: ConversationOut
    messages: list[MessageOut]


class AgentRunOut(ORMModel):
    id: str
    conversation_id: str | None
    provider_mode: str
    model_id: str
    prompt: str
    context_scope: str
    intent: str
    plan_json: list[dict[str, Any]]
    tool_results_json: list[dict[str, Any]]
    response_text: str
    status: str
    error_message: str | None
    created_at: datetime
    completed_at: datetime | None


class AgentChatResponse(BaseModel):
    conversation: ConversationOut
    run: AgentRunOut
    message: MessageOut
