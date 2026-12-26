"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { Paginated, Ticket, TicketDraftReply } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/state-panels";

export default function SupportPage() {
  const { activeWorkspace } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, TicketDraftReply>>({});
  const [draftingId, setDraftingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<Paginated<Ticket>>("/api/v1/crm/tickets");
      setTickets(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load tickets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, activeWorkspace?.workspace_id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest<Ticket>("/api/v1/crm/tickets", {
        method: "POST",
        body: JSON.stringify({ subject, description: description || null, priority }),
      });
      setSubject("");
      setDescription("");
      setPriority("medium");
      setShowAdd(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create ticket.");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (ticketId: string, status: string) => {
    try {
      await apiRequest<Ticket>(`/api/v1/crm/tickets/${ticketId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Status update failed.");
    }
  };

  const draftReply = async (ticketId: string, queueApproval: boolean) => {
    setDraftingId(ticketId);
    setError(null);
    try {
      const res = await apiRequest<TicketDraftReply>(
        `/api/v1/crm/tickets/${ticketId}/draft-reply?queue_approval=${queueApproval}`,
        { method: "POST" }
      );
      setDrafts((prev) => ({ ...prev, [ticketId]: res }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "AI draft reply failed.");
    } finally {
      setDraftingId(null);
    }
  };

  if (loading) return <LoadingPanel label="Loading support tickets..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Customer Support</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Trackable workspace tickets with live Sarvam AI reply drafting & Tier 3 approval gate.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          New Ticket
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="rounded-lg border bg-surface p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="Ticket subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink sm:col-span-2"
            />
            <select
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as "low" | "medium" | "high" | "urgent")
              }
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <textarea
            placeholder="Issue details..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="w-full rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
            >
              {saving ? "Creating..." : "Create ticket"}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-md border px-3 py-1.5 text-xs text-ink-muted"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {tickets.length === 0 ? (
        <EmptyPanel
          title="No support tickets"
          description="Create one here or ask NEXORA to open a ticket from any customer issue."
        />
      ) : (
        <div className="divide-y rounded-lg border bg-surface">
          {tickets.map((t) => {
            const draft = drafts[t.id];
            return (
              <div key={t.id} className="px-4 py-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-ink">{t.subject}</span>
                    {t.is_demo && <StatusBadge status="demo" />}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={t.status} />
                    <span className="rounded border bg-canvas px-2 py-0.5 text-[10px] uppercase text-ink-muted">
                      {t.priority}
                    </span>
                    <button
                      type="button"
                      disabled={draftingId === t.id}
                      onClick={() => void draftReply(t.id, false)}
                      className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent hover:bg-accent/20 disabled:opacity-50"
                    >
                      {draftingId === t.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      AI Draft Reply
                    </button>
                    {t.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={() => void updateStatus(t.id, "resolved")}
                        className="rounded border bg-canvas px-2 py-0.5 text-[11px] text-ink hover:bg-surface-muted"
                      >
                        Mark resolved
                      </button>
                    )}
                  </div>
                </div>
                {t.description && <p className="text-xs text-ink-muted">{t.description}</p>}
                <p className="text-[11px] text-ink-muted">
                  Channel: {t.channel} • {formatRelativeTime(t.created_at)}
                </p>

                {draft && (
                  <div className="rounded-md border bg-canvas p-3 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink">AI Draft Reply</span>
                        <StatusBadge
                          status={draft.provider_mode === "live_sarvam" ? "live" : "demo"}
                          label={
                            draft.provider_mode === "live_sarvam" ? draft.model_id : "Demo fallback"
                          }
                        />
                      </div>
                      {draft.queued_approval_id ? (
                        <Link
                          href="/approvals"
                          className="text-[11px] font-medium text-amber-600 hover:underline dark:text-amber-400"
                        >
                          Queued in Approval Inbox →
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void draftReply(t.id, true)}
                          className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
                        >
                          Queue send for approval
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-ink-muted">{draft.draft_reply}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
