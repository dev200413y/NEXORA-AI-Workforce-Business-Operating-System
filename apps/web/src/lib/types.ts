export interface UserOut {
  id: string;
  email: string;
  full_name: string;
  is_demo: boolean;
}

export interface WorkspaceMembership {
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  workspace_type: string;
  is_demo: boolean;
  role: string;
}

export interface AuthSession {
  access_token: string;
  token_type: string;
  user: UserOut;
  active_workspace: WorkspaceMembership;
  memberships: WorkspaceMembership[];
}

export interface MeResponse {
  user: UserOut;
  active_workspace: WorkspaceMembership;
  memberships: WorkspaceMembership[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit_price_inr: number;
  stock_qty: number;
  reorder_level: number;
  unit: string;
  supplier_name: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  batch_no: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductScanOut {
  model: string;
  name: string | null;
  brand: string | null;
  category: string | null;
  mrp_inr: number | null;
  unit: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  batch_no: string | null;
  confidence_note: string;
  requires_human_review: boolean;
  latency_ms: number;
}

export interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  notes: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface Lead {
  id: string;
  title: string;
  contact_name: string | null;
  contact_email: string | null;
  source: string;
  status: string;
  value_inr: number;
  notes: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface Ticket {
  id: string;
  subject: string;
  description: string | null;
  status: string;
  priority: string;
  channel: string;
  is_demo: boolean;
  created_at: string;
}

export interface ActivityItem {
  id: string;
  activity_type: string;
  summary: string;
  status: string;
  source_agent: string | null;
  created_at: string;
}

export interface Approval {
  id: string;
  action_type: string;
  permission_tier: number;
  title: string;
  summary: string;
  payload_json: Record<string, unknown>;
  status: string;
  requested_by_agent: string;
  reviewed_by_user_id: string | null;
  reviewed_at: string | null;
  resolution_note: string | null;
  created_at: string;
}

export interface IntegrationHealth {
  provider: string;
  display_name: string;
  category: string;
  status: "live" | "demo" | "disconnected" | "expired" | "not_configured" | "error" | string;
  scopes: string[];
  supported_actions: string[];
  last_error: string | null;
  meta: Record<string, unknown>;
  checked_at: string;
}

export interface LedgerEntry {
  id: string;
  run_id: string;
  agent_name: string;
  action: string;
  permission_tier: number;
  status: string;
  input_summary: string;
  result_summary: string;
  result_payload_json: Record<string, unknown>;
  verification_ref: string | null;
  created_at: string;
}

export interface ExceptionItem {
  id: string;
  severity: "warning" | "error" | "info";
  category: string;
  title: string;
  detail: string;
  href: string;
}

export interface OverviewSummary {
  workspace_name: string;
  workspace_type: string;
  is_demo: boolean;
  database_dialect: string;
  is_sqlite_fallback: boolean;
  counts: {
    total_products: number;
    low_stock_products: number;
    total_customers: number;
    total_leads: number;
    open_tickets: number;
    pending_approvals: number;
  };
  exceptions: ExceptionItem[];
  recent_ledger: LedgerEntry[];
  integrations: IntegrationHealth[];
}

export interface ToolResult {
  tool_name: string;
  agent_name: string;
  permission_tier: number;
  status: string;
  summary: string;
  data: Record<string, unknown>;
  verification_ref: string | null;
}

export interface Conversation {
  id: string;
  title: string;
  context_scope: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system" | string;
  content: string;
  run_id: string | null;
  metadata_json: {
    provider_mode?: string;
    model_id?: string;
    status?: string;
    tool_count?: number;
    tool_results?: ToolResult[];
    error_message?: string | null;
    context_scope?: string;
  };
  created_at: string;
}

export interface ConversationDetail {
  conversation: Conversation;
  messages: ChatMessage[];
}

export interface AgentRun {
  id: string;
  conversation_id: string | null;
  provider_mode: string;
  model_id: string;
  prompt: string;
  context_scope: string;
  intent: string;
  plan_json: Array<{ name: string; args: Record<string, unknown>; reason: string }>;
  tool_results_json: ToolResult[];
  response_text: string;
  status: string;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AgentChatResponse {
  conversation: Conversation;
  run: AgentRun;
  message: ChatMessage;
}

export interface TicketDraftReply {
  ticket_id: string;
  draft_reply: string;
  suggested_priority: string;
  provider_mode: string;
  model_id: string;
  queued_approval_id: string | null;
}

export interface BrandProfile {
  id: string;
  name: string;
  audience: string;
  tone: string;
  terminology: string;
  prohibited_claims: string;
  is_demo: boolean;
  created_at: string;
}

export interface ContentPack {
  id: string;
  brand_profile_id: string | null;
  topic: string;
  objective: string;
  language: string;
  provider_mode: string;
  model_id: string;
  variants_json: {
    linkedin_post?: string;
    instagram_caption?: string;
    video_script?: string;
    blog_outline?: string;
    creative_brief?: string;
  };
  status: string;
  approval_id: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface VoiceTranscribeOut {
  transcript: string;
  language_code: string;
  model: string;
  mode: string;
}

export interface VoiceSynthesizeOut {
  audio_base64: string;
  mime_type: string;
  language_code: string;
  speaker: string;
  model: string;
}

export interface VoiceAskOut {
  transcript: string;
  detected_language: string;
  conversation_id: string;
  run_id: string;
  provider_mode: string;
  status: string;
  reply_text: string;
  tool_results: ToolResult[];
  audio_base64: string | null;
  mime_type: string | null;
  tts_error: string | null;
}

export interface VoiceInteraction {
  id: string;
  direction: string;
  language_code: string;
  transcript: string;
  reply_text: string;
  stt_model: string;
  tts_model: string | null;
  agent_run_id: string | null;
  status: string;
  created_at: string;
}

export interface DailyBriefing {
  workspace_name: string;
  generated_at: string;
  headline: string;
  summary_text: string;
  highlights: string[];
  missing_data_notes: string[];
  counts: OverviewSummary["counts"];
  provider_mode: string;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_price_inr: number;
  line_total_inr: number;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  due_date: string | null;
  subtotal_inr: number;
  tax_rate_pct: number;
  tax_inr: number;
  total_inr: number;
  status: string;
  source: string;
  notes: string | null;
  is_demo: boolean;
  items: InvoiceItem[];
  created_at: string;
}

export interface InvoiceParseOut {
  job_id: string;
  status: string;
  model: string;
  extracted: Record<string, unknown>;
  requires_human_review: boolean;
  note: string;
}

export interface ActionTask {
  id: string;
  title: string;
  task_type: "task" | "follow_up" | "reminder" | "gmail_draft" | string;
  due_label: string;
  priority: "low" | "medium" | "high" | string;
  status: "pending" | "awaiting_approval" | "done" | "snoozed" | string;
  contact_hint: string | null;
  email_to: string | null;
  email_subject: string | null;
  email_body: string | null;
  source: string;
  language_code: string;
  provider_mode: string;
  model_id: string;
  latency_ms: number;
  approval_id: string | null;
  raw_prompt: string;
  is_demo: boolean;
  created_at: string;
}

export interface StudioReceiptStep {
  step: string;
  status: string;
  detail: string;
}

export interface StudioCaptureResponse {
  task: ActionTask;
  confirmation: string;
  provider_mode: string;
  model_id: string;
  latency_ms: number;
  receipt: StudioReceiptStep[];
  audio_base64: string | null;
  mime_type: string | null;
  gmail_connected: boolean;
}

export interface StudioExtractResponse {
  transcript: string;
  detected_language: string;
  provider_mode: string;
  model_id: string;
  latency_ms: number;
  is_action?: boolean;
  is_update?: boolean;
  should_prompt_login?: boolean;
  needs_photo?: boolean;
  photo_purpose?: "bill" | "product" | "general" | null;
  intent?:
    | "action"
    | "web_lookup"
    | "bill_draft"
    | "store_builder"
    | "khata_entry"
    | "open_app"
    | "open_video_call"
    | "chat";
  source_label?: string | null;
  source_url?: string | null;
  open_action?: {
    app_name: string;
    label: string;
    url: string;
    target: "external" | "internal";
    prefilled_text?: string | null;
    note?: string | null;
  } | null;
  storefront_path?: string | null;
  store_config?: StoreConfigData | null;
  khata_entry?: {
    id: string;
    party_name: string;
    party_type: string;
    entry_type: string;
    amount_inr: number;
    note?: string | null;
  } | null;
  bill_draft?: {
    supplier?: string | null;
    customer_name?: string | null;
    invoice_no?: string | null;
    date?: string | null;
    tax_rate_pct?: number | null;
    subtotal_inr?: number | null;
    tax_inr?: number | null;
    total_inr?: number | null;
    notes?: string | null;
    items: Array<{
      name?: string;
      description?: string;
      qty?: number;
      quantity?: number;
      rate_inr?: number | null;
      unit_price_inr?: number | null;
      total_inr?: number | null;
    }>;
  } | null;
  title: string;
  task_type: "task" | "follow_up" | "reminder" | "gmail_draft";
  due_label: string;
  priority: "low" | "medium" | "high";
  contact_hint: string | null;
  email_to: string | null;
  email_subject: string | null;
  email_body: string | null;
  spoken_confirmation: string;
  audio_base64: string | null;
  mime_type: string | null;
}

export interface StoreShowcaseProduct {
  name: string;
  category: string;
  price_inr: number;
  unit: string;
  badge?: string | null;
  description?: string;
}

export interface StoreConfigData {
  store_name?: string | null;
  hero_headline: string;
  tagline: string;
  business_type: string;
  primary_color: string;
  bg_color: string;
  accent_color: string;
  delivery_badge: string;
  cta_label: string;
  whatsapp_number?: string | null;
  announcement?: string | null;
  highlights: string[];
  categories?: string[];
  showcase_products?: StoreShowcaseProduct[];
  faqs: Array<{ q: string; a: string }>;
  model_id: string;
}

export interface StudioImageAnalyzeOut {
  kind: "bill" | "product" | "general";
  model: string;
  summary: string;
  bill?: NonNullable<StudioExtractResponse["bill_draft"]> | null;
  product?: {
    name: string | null;
    brand: string | null;
    category: string | null;
    mrp_inr: number | null;
    unit: string | null;
    mfg_date: string | null;
    expiry_date: string | null;
    batch_no: string | null;
    confidence_note: string;
  } | null;
  latency_ms: number;
  requires_human_review: boolean;
}
