"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { Paginated, Ticket } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/state-panels";

export default function SupportPage() {
  const { activeWorkspace } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  if (loading) return <LoadingPanel label="Loading support tickets..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Customer Support</h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Trackable tickets grounded in workspace records. AI triage activates in Phase 4.
        </p>
      </div>
      {tickets.length === 0 ? (
        <EmptyPanel
          title="No support tickets"
          description="Conversation-to-ticket workflows will create trackable items here."
        />
      ) : (
        <div className="divide-y rounded-lg border bg-surface">
          {tickets.map((t) => (
            <div key={t.id} className="px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-ink">{t.subject}</span>
                  {t.is_demo && <StatusBadge status="demo" />}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={t.status} />
                  <span className="rounded border bg-canvas px-2 py-0.5 text-[10px] uppercase text-ink-muted">
                    {t.priority}
                  </span>
                </div>
              </div>
              {t.description && <p className="mt-1 text-xs text-ink-muted">{t.description}</p>}
              <p className="mt-1.5 text-[11px] text-ink-muted">
                Channel: {t.channel} • {formatRelativeTime(t.created_at)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
