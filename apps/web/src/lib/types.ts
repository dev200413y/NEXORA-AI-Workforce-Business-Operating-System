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
  is_demo: boolean;
  created_at: string;
  updated_at: string;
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
