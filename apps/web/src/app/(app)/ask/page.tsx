"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type {
  AgentChatResponse,
  ChatMessage,
  Conversation,
  ConversationDetail,
  Paginated,
  ToolResult,
} from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { ErrorPanel } from "@/components/state-panels";

const QUICK_PROMPTS = [
  "Check if KVR-LED-12W is available in stock, log a CRM follow-up activity for Deshmukh Interiors, and email them a quote.",
  "Show all low-stock SKUs and remind the supplier to restock.",
  "Create a high-priority support ticket for delayed carafe delivery.",
  "Give me a CRM summary of our leads and open tickets.",
  "Transfer money to the vendor and issue refund now.",
];

type Scope = "all" | "inventory" | "crm" | "support";

function ToolTraceCard({ results }: { results: ToolResult[] }) {
  if (!results.length) return null;
  const hasApproval = results.some((r) => r.status === "awaiting_approval");
  return (
    <div className="mt-3 space-y-2 rounded-md border bg-canvas p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink">
          <Wrench className="h-3.5 w-3.5 text-accent" />
          Verified Tool Execution ({results.length})
        </span>
        {hasApproval && (
          <Link
            href="/approvals"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 hover:underline dark:text-amber-400"
          >
            Review in Approval Inbox
            <ArrowRight className="h-3 w-3" />
          </Link>
        )}
      </div>
      <div className="space-y-1.5">
        {results.map((r, idx) => (
          <div
            key={`${r.tool_name}-${idx}`}
            className="rounded border bg-surface px-2.5 py-2 text-[11px]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-semibold text-ink">{r.tool_name}</span>
                <span className="text-ink-muted">• {r.agent_name}</span>
                <span className="rounded bg-surface-muted px-1 py-0.5 text-[10px] text-ink-muted">
                  Tier {r.permission_tier}
                </span>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-ink-muted">{r.summary}</p>
            {r.verification_ref && (
              <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                ref: {r.verification_ref}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AskNexoraPage() {
  const { activeWorkspace } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiRequest<Paginated<Conversation>>("/api/v1/agent/conversations");
      setConversations(res.items);
    } catch {
      // Non-fatal on initial empty state.
    }
  }, []);

  const openConversation = useCallback(async (id: string) => {
    setActiveConvId(id);
    setError(null);
    try {
      const detail = await apiRequest<ConversationDetail>(`/api/v1/agent/conversations/${id}`);
      setMessages(detail.messages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load conversation.");
    }
  }, []);

  useEffect(() => {
    setActiveConvId(null);
    setMessages([]);
    void loadConversations();
  }, [activeWorkspace?.workspace_id, loadConversations]);

  const sendPrompt = async (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || sending) return;
    setSending(true);
    setError(null);
    setPrompt("");
    try {
      const res = await apiRequest<AgentChatResponse>("/api/v1/agent/chat", {
        method: "POST",
        body: JSON.stringify({
          prompt: cleaned,
          conversation_id: activeConvId,
          context_scope: scope,
        }),
      });
      setActiveConvId(res.conversation.id);
      const detail = await apiRequest<ConversationDetail>(
        `/api/v1/agent/conversations/${res.conversation.id}`
      );
      setMessages(detail.messages);
      await loadConversations();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Request failed.");
      setPrompt(cleaned);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_1fr] h-[calc(100vh-8rem)] min-h-[540px]">
      {/* Conversation History Sidebar */}
      <aside className="flex flex-col rounded-lg border bg-surface overflow-hidden">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <span className="text-xs font-semibold text-ink">Conversations</span>
          <button
            type="button"
            onClick={() => {
              setActiveConvId(null);
              setMessages([]);
              setError(null);
            }}
            className="inline-flex items-center gap-1 rounded border bg-canvas px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New
          </button>
        </div>
        <div className="flex-1 overflow-y-auto divide-y">
          {conversations.length === 0 ? (
            <p className="p-3 text-xs text-ink-muted">No conversations yet in this workspace.</p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void openConversation(c.id)}
                className={`w-full px-3 py-2.5 text-left transition-colors hover:bg-surface-muted/60 ${
                  activeConvId === c.id ? "bg-accent/10 border-l-2 border-accent" : ""
                }`}
              >
                <p className="truncate text-xs font-medium text-ink">{c.title}</p>
                <p className="mt-0.5 text-[10px] text-ink-muted">
                  {c.context_scope} • {formatRelativeTime(c.updated_at)}
                </p>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="flex flex-col rounded-lg border bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <h1 className="text-sm font-semibold text-ink">Ask NEXORA</h1>
              <StatusBadge status="demo" label="LangGraph Orchestrator" />
            </div>
            <p className="text-[11px] text-ink-muted">
              Uses live Sarvam V2 when SARVAM_API_KEY is set, or transparent deterministic fallback
              against real workspace records.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-ink-muted">Scope:</span>
            <select
              aria-label="Context scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as Scope)}
              className="rounded-md border bg-canvas px-2 py-1 text-xs text-ink"
            >
              <option value="all">All workspace data</option>
              <option value="inventory">Inventory only</option>
              <option value="crm">CRM only</option>
              <option value="support">Support only</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && <ErrorPanel message={error} />}

          {messages.length === 0 ? (
            <div className="mx-auto max-w-2xl space-y-5 py-6">
              <div className="text-center space-y-1.5">
                <p className="text-base font-semibold text-ink">
                  Ask in English, Hindi, or Hinglish
                </p>
                <p className="text-xs text-ink-muted">
                  NEXORA plans work, runs typed tools against{" "}
                  <span className="font-medium text-ink">
                    {activeWorkspace?.workspace_name}
                  </span>
                  , gates Tier 3 external actions in the Approval Inbox, and logs verified outcomes.
                </p>
              </div>
              <div className="grid gap-2">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => void sendPrompt(qp)}
                    className="flex items-center justify-between gap-2 rounded-md border bg-canvas px-3.5 py-2.5 text-left text-xs text-ink hover:border-accent/60 hover:bg-surface-muted/60"
                  >
                    <span>{qp}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-accent" />
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-accent-teal" />
                Tier 3 external actions require approval • Tier 4 financial transfers blocked
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-lg border px-4 py-3 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "border-accent/40 bg-accent/12 text-ink"
                      : "bg-surface-muted/40 text-ink"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <StatusBadge
                        status={
                          m.metadata_json.provider_mode === "live_sarvam" ? "live" : "demo"
                        }
                        label={
                          m.metadata_json.provider_mode === "live_sarvam"
                            ? `Live Sarvam (${m.metadata_json.model_id || "sarvam-105b"})`
                            : "Demo fallback"
                        }
                      />
                      {m.metadata_json.status && (
                        <StatusBadge status={m.metadata_json.status} />
                      )}
                      <span className="text-[10px] text-ink-muted">
                        {formatRelativeTime(m.created_at)}
                      </span>
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{m.content}</div>
                  {m.role === "assistant" && m.metadata_json.tool_results && (
                    <ToolTraceCard results={m.metadata_json.tool_results} />
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              Running LangGraph plan → permission gate → tool verification...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(prompt);
          }}
          className="flex items-center gap-2 border-t bg-canvas p-3"
        >
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about stock, create a ticket, log a CRM follow-up, or draft an email..."
            className="flex-1 rounded-md border bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !prompt.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Run
          </button>
        </form>
      </section>
    </div>
  );
}
