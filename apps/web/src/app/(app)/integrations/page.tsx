"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { IntegrationHealth } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { ErrorPanel, LoadingPanel } from "@/components/state-panels";

export default function IntegrationsPage() {
  const [items, setItems] = useState<IntegrationHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<IntegrationHealth[]>("/api/v1/integrations");
      setItems(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load integration health.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingPanel label="Checking registered adapters..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Integrations & Adapter Health
        </h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Honest backend status for Sarvam AI and external connectors. Secrets remain server-side.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {items.map((item) => (
          <div key={item.provider} className="rounded-lg border bg-surface p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">{item.display_name}</p>
                <p className="text-[11px] uppercase tracking-wider text-ink-muted">
                  {item.category.replaceAll("_", " ")} • {item.provider}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </div>

            {item.last_error && (
              <p className="rounded-md border bg-canvas px-3 py-2 text-xs text-ink-muted">
                {item.last_error}
              </p>
            )}

            {typeof item.meta?.model === "string" && (
              <p className="text-xs text-ink-muted">
                Verified model ID:{" "}
                <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-ink">
                  {item.meta.model}
                </span>
              </p>
            )}

            <div className="flex flex-wrap gap-1.5">
              {item.supported_actions.map((action) => (
                <span
                  key={action}
                  className="rounded border bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted"
                >
                  {action}
                </span>
              ))}
            </div>

            <p className="text-[10px] text-ink-muted">
              Checked {formatRelativeTime(item.checked_at)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
