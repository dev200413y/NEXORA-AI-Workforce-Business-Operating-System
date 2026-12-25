"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { Approval, Paginated } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import {
  EmptyPanel,
  ErrorPanel,
  LoadingPanel,
  PermissionDeniedPanel,
} from "@/components/state-panels";

export default function ApprovalsPage() {
  const { activeWorkspace } = useAuth();
  const [items, setItems] = useState<Approval[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [permError, setPermError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<Paginated<Approval>>("/api/v1/approvals");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load approval queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, activeWorkspace?.workspace_id]);

  const decide = async (id: string, action: "approve" | "reject") => {
    setBusyId(id);
    setPermError(null);
    setError(null);
    try {
      await apiRequest(`/api/v1/approvals/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({
          note:
            action === "approve"
              ? "Approved via NEXORA Approval Inbox (no external provider connected)."
              : "Rejected via NEXORA Approval Inbox.",
        }),
      });
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setPermError(err.message);
      } else {
        setError(err instanceof ApiError ? err.message : "Decision failed.");
      }
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingPanel label="Loading Approval Inbox..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Approval Inbox</h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Tier 3 external actions are blocked until explicitly reviewed. Every decision writes to
          the Agent Work Ledger and Audit Log.
        </p>
      </div>

      {permError && <PermissionDeniedPanel message={permError} />}

      {items.length === 0 ? (
        <EmptyPanel
          title="No approval requests"
          description="Actions requiring human sign-off (emails, calls, posts, reminders) appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-lg border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">{item.title}</span>
                    <StatusBadge status={item.status} />
                    <span className="rounded border bg-canvas px-1.5 py-0.5 text-[10px] text-ink-muted">
                      Tier {item.permission_tier} • {item.action_type}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted">{item.summary}</p>
                  <p className="text-[11px] text-ink-muted">
                    Requested by <span className="font-mono">{item.requested_by_agent}</span> •{" "}
                    {formatRelativeTime(item.created_at)}
                  </p>
                </div>

                {item.status === "awaiting_approval" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, "approve")}
                      className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, "reject")}
                      className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>

              {item.resolution_note && (
                <p className="mt-3 rounded border bg-canvas px-3 py-2 text-[11px] text-ink-muted">
                  Decision note: {item.resolution_note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
