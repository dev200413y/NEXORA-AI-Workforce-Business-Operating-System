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
    mfg_date: str | None = Field(default=None, max_length=32)
    expiry_date: str | None = Field(default=None, max_length=32)
    batch_no: str | None = Field(default=None, max_length=64)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    category: str | None = Field(default=None, max_length=100)
    unit_price_inr: Decimal | None = Field(default=None, ge=0)
    stock_qty: int | None = Field(default=None, ge=0)
    reorder_level: int | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, max_length=32)
    supplier_name: str | None = Field(default=None, max_length=160)
    mfg_date: str | None = Field(default=None, max_length=32)
    expiry_date: str | None = Field(default=None, max_length=32)
    batch_no: str | None = Field(default=None, max_length=64)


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
    mfg_date: str | None = None
    expiry_date: str | None = None
    batch_no: str | None = None
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class ProductScanOut(BaseModel):
    model: str
    name: str | None = None
    brand: str | None = None
    category: str | None = None
    mrp_inr: float | None = None
    unit: str | None = None
    mfg_date: str | None = None
    expiry_date: str | None = None
    batch_no: str | None = None
    confidence_note: str
    requires_human_review: bool = True
    latency_ms: int = 0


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


# --- Phase 4 Support AI Triage & Creator Studio ---
class TicketDraftReplyOut(BaseModel):
    ticket_id: str
    draft_reply: str
    suggested_priority: str
    provider_mode: str
    model_id: str
    queued_approval_id: str | None = None


class BrandProfileCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    audience: str = Field(default="", max_length=240)
    tone: str = Field(default="clear, practical", max_length=160)
    terminology: str = Field(default="", max_length=600)
    prohibited_claims: str = Field(default="", max_length=600)


class BrandProfileOut(ORMModel):
    id: str
    name: str
    audience: str
    tone: str
    terminology: str
    prohibited_claims: str
    is_demo: bool
    created_at: datetime


class ContentGenerateRequest(BaseModel):
    brand_profile_id: str | None = Field(default=None, max_length=64)
    topic: str = Field(min_length=3, max_length=240)
    objective: str = Field(default="awareness", max_length=200)
    audience: str = Field(default="", max_length=240)
    language: str = Field(default="English", max_length=40)


class ContentPackOut(ORMModel):
    id: str
    brand_profile_id: str | None
    topic: str
    objective: str
    language: str
    provider_mode: str
    model_id: str
    variants_json: dict[str, Any]
    status: str
    approval_id: str | None
    is_demo: bool
    created_at: datetime


# --- Phase 5 Voice & Daily Business Pulse ---
class VoiceTranscribeOut(BaseModel):
    transcript: str
    language_code: str
    model: str
    mode: str


class VoiceSynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2400)
    language_code: str = Field(default="en-IN", max_length=16)
    speaker: str = Field(default="simran_enhi_customer", max_length=80)
    output_audio_codec: Literal["mp3", "wav"] = "mp3"


class VoiceSynthesizeOut(BaseModel):
    audio_base64: str
    mime_type: str
    language_code: str
    speaker: str
    model: str


class VoiceAskOut(BaseModel):
    transcript: str
    detected_language: str
    conversation_id: str
    run_id: str
    provider_mode: str
    status: str
    reply_text: str
    tool_results: list[dict[str, Any]]
    audio_base64: str | None = None
    mime_type: str | None = None
    tts_error: str | None = None


class VoiceInteractionOut(ORMModel):
    id: str
    direction: str
    language_code: str
    transcript: str
    reply_text: str
    stt_model: str
    tts_model: str | None
    agent_run_id: str | None
    status: str
    created_at: datetime


class DailyBriefingOut(BaseModel):
    workspace_name: str
    generated_at: datetime
    headline: str
    summary_text: str
    highlights: list[str]
    missing_data_notes: list[str]
    counts: OverviewCounts
    provider_mode: str


# --- Phase 6 Finance & Billing ---
class InvoiceItemCreate(BaseModel):
    description: str = Field(min_length=2, max_length=220)
    quantity: int = Field(ge=1, le=100000)
    unit_price_inr: Decimal = Field(ge=0)


class InvoiceItemOut(ORMModel):
    id: str
    description: str
    quantity: int
    unit_price_inr: float
    line_total_inr: float


class InvoiceCreate(BaseModel):
    invoice_number: str = Field(min_length=2, max_length=64)
    customer_name: str = Field(min_length=2, max_length=160)
    due_date: str | None = Field(default=None, max_length=32)
    tax_rate_pct: Decimal = Field(default=Decimal("18"), ge=0, le=50)
    source: str = Field(default="manual", max_length=40)
    notes: str | None = Field(default=None, max_length=1000)
    items: list[InvoiceItemCreate] = Field(min_length=1, max_length=50)


class InvoiceOut(ORMModel):
    id: str
    invoice_number: str
    customer_name: str
    due_date: str | None
    subtotal_inr: float
    tax_rate_pct: float
    tax_inr: float
    total_inr: float
    status: str
    source: str
    notes: str | None
    is_demo: bool
    items: list[InvoiceItemOut]
    created_at: datetime


class InvoiceParseOut(BaseModel):
    job_id: str
    status: str
    model: str
    extracted: dict[str, Any]
    requires_human_review: bool
    note: str


# --- Focused Execution Studio ---
class StudioCaptureRequest(BaseModel):
    prompt: str = Field(min_length=2, max_length=1500)
    language_code: str = Field(default="en-IN", max_length=24)
    current_form: dict[str, Any] | None = None
    current_bill: dict[str, Any] | None = None
    has_photo: bool = False
    history: list[dict[str, str]] | None = None


class ActionTaskOut(ORMModel):
    id: str
    title: str
    task_type: str
    due_label: str
    priority: str
    status: str
    contact_hint: str | None
    email_to: str | None
    email_subject: str | None
    email_body: str | None
    source: str
    language_code: str
    provider_mode: str
    model_id: str
    latency_ms: int
    approval_id: str | None
    raw_prompt: str
    is_demo: bool
    created_at: datetime


class ActionTaskUpdate(BaseModel):
    status: Literal["pending", "awaiting_approval", "done", "snoozed"] | None = None
    due_label: str | None = Field(default=None, max_length=80)
    email_subject: str | None = Field(default=None, max_length=240)
    email_body: str | None = Field(default=None, max_length=2000)


class StudioReceiptStep(BaseModel):
    step: str
    status: str
    detail: str


class StudioCaptureResponse(BaseModel):
    task: ActionTaskOut
    confirmation: str
    provider_mode: str
    model_id: str
    latency_ms: int
    receipt: list[StudioReceiptStep]
    audio_base64: str | None = None
    mime_type: str | None = None
    gmail_connected: bool


class StudioExtractResponse(BaseModel):
    transcript: str
    detected_language: str
    provider_mode: str
    model_id: str
    latency_ms: int
    is_action: bool = True
    is_update: bool = False
    should_prompt_login: bool = False
    needs_photo: bool = False
    photo_purpose: Literal["bill", "product", "general"] | None = None
    intent: Literal[
        "action",
        "web_lookup",
        "bill_draft",
        "store_builder",
        "khata_entry",
        "open_app",
        "open_video_call",
        "chat",
    ] = "action"
    source_label: str | None = None
    source_url: str | None = None
    bill_draft: dict[str, Any] | None = None
    store_config: dict[str, Any] | None = None
    storefront_path: str | None = None
    khata_entry: dict[str, Any] | None = None
    open_action: dict[str, Any] | None = None
    title: str
    task_type: Literal["task", "follow_up", "reminder", "gmail_draft"]
    due_label: str
    priority: Literal["low", "medium", "high"]
    contact_hint: str | None = None
    email_to: str | None = None
    email_subject: str | None = None
    email_body: str | None = None
    spoken_confirmation: str
    audio_base64: str | None = None
    mime_type: str | None = None


class StudioImageAnalyzeOut(BaseModel):
    kind: Literal["bill", "product", "general"]
    model: str
    summary: str
    bill: dict[str, Any] | None = None
    product: dict[str, Any] | None = None
    latency_ms: int
    requires_human_review: bool = True


class StudioCommitRequest(BaseModel):
    title: str = Field(min_length=2, max_length=220)
    task_type: Literal["task", "follow_up", "reminder", "gmail_draft"] = "task"
    due_label: str = Field(default="Today", max_length=80)
    priority: Literal["low", "medium", "high"] = "medium"
    contact_hint: str | None = Field(default=None, max_length=160)
    email_to: str | None = Field(default=None, max_length=255)
    email_subject: str | None = Field(default=None, max_length=240)
    email_body: str | None = Field(default=None, max_length=2000)
    source: Literal["voice", "text", "manual"] = "voice"
    language_code: str = Field(default="en-IN", max_length=24)
    raw_prompt: str = Field(default="", max_length=1500)
    provider_mode: str = Field(default="live_sarvam", max_length=32)
    model_id: str = Field(default="sarvam-105b", max_length=64)
    latency_ms: int = Field(default=0, ge=0)
    speak_confirmation: bool = True
    speaker: str = Field(default="simran_enhi_customer", max_length=80)
