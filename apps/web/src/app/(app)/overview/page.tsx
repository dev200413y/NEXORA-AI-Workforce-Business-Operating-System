"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Database, ShieldAlert, Volume2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { DailyBriefing, OverviewSummary, VoiceSynthesizeOut } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/state-panels";

export default function OverviewPage() {
  const { activeWorkspace } = useAuth();
  const [data, setData] = useState<OverviewSummary | null>(null);
  const [pulse, setPulse] = useState<DailyBriefing | null>(null);
  const [playingPulse, setPlayingPulse] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, briefing] = await Promise.all([
        apiRequest<OverviewSummary>("/api/v1/overview/summary"),
        apiRequest<DailyBriefing>("/api/v1/dashboard/daily-briefing"),
      ]);
      setData(res);
      setPulse(briefing);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  const playBriefing = async () => {
    if (!pulse) return;
    setPlayingPulse(true);
    try {
      const res = await apiRequest<VoiceSynthesizeOut>("/api/v1/voice/synthesize", {
        method: "POST",
        body: JSON.stringify({
          text: pulse.summary_text,
          language_code: "en-IN",
          speaker: "simran_enhi_customer",
          output_audio_codec: "mp3",
        }),
      });
      if (audioRef.current) {
        audioRef.current.src = `data:${res.mime_type};base64,${res.audio_base64}`;
        await audioRef.current.play().catch(() => {});
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Voice briefing unavailable.");
    } finally {
      setPlayingPulse(false);
    }
  };

  useEffect(() => {
    void load();
  }, [load, activeWorkspace?.workspace_id]);

  if (loading) return <LoadingPanel label="Loading workspace overview..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;
  if (!data) return <EmptyPanel title="No overview data" description="Workspace returned empty." />;

  const kpis = [
    { label: "Total Products", value: data.counts.total_products, href: "/inventory" },
    {
      label: "Low-Stock Alerts",
      value: data.counts.low_stock_products,
      href: "/inventory?low_stock=1",
      alert: data.counts.low_stock_products > 0,
    },
    { label: "Active Leads", value: data.counts.total_leads, href: "/crm" },
    { label: "Open Tickets", value: data.counts.open_tickets, href: "/support" },
    {
      label: "Pending Approvals",
      value: data.counts.pending_approvals,
      href: "/approvals",
      alert: data.counts.pending_approvals > 0,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {data.workspace_name}
            </h1>
            <StatusBadge status={data.is_demo ? "demo" : "live"} />
            <span className="inline-flex items-center gap-1 rounded-md border bg-surface px-2 py-0.5 text-[11px] text-ink-muted">
              <Database className="h-3 w-3" />
              {data.is_sqlite_fallback ? "SQLite fallback" : data.database_dialect}
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            Exception-first workspace pulse backed by live database records.
          </p>
        </div>

        <Link
          href="/ask"
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
        >
          Ask NEXORA
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <Link
            key={kpi.label}
            href={kpi.href}
            className="rounded-lg border bg-surface p-4 transition-colors hover:border-accent/50"
          >
            <p className="text-xs font-medium text-ink-muted">{kpi.label}</p>
            <p
              className={`mt-2 text-2xl font-semibold tracking-tight ${
                kpi.alert ? "text-amber-600 dark:text-amber-400" : "text-ink"
              }`}
            >
              {kpi.value}
            </p>
          </Link>
        ))}
      </div>

      {/* Daily Business Pulse */}
      <audio ref={audioRef} className="hidden" />
      {pulse && (
        <section className="rounded-lg border bg-surface p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ink">Daily Business Pulse</h2>
              <StatusBadge status="verified" label="Evidence-backed" />
            </div>
            <button
              type="button"
              disabled={playingPulse}
              onClick={() => void playBriefing()}
              className="inline-flex items-center gap-1.5 rounded-md border bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
            >
              <Volume2 className="h-3.5 w-3.5 text-accent" />
              {playingPulse ? "Generating audio..." : "Listen (Bulbul TTS)"}
            </button>
          </div>
          <p className="text-xs text-ink-muted">{pulse.summary_text}</p>
          <div className="flex flex-wrap gap-1.5">
            {pulse.highlights.map((h) => (
              <span
                key={h}
                className="rounded border bg-canvas px-2 py-0.5 text-[11px] text-ink-muted"
              >
                {h}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Main grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Exception Queue */}
          <section className="rounded-lg border bg-surface">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                Exception Queue
              </h2>
              <span className="text-xs text-ink-muted">{data.exceptions.length} active</span>
            </div>
            <div className="divide-y">
              {data.exceptions.length === 0 ? (
                <p className="p-5 text-xs text-ink-muted">No open exceptions for this workspace.</p>
              ) : (
                data.exceptions.map((exc) => (
                  <Link
                    key={exc.id}
                    href={exc.href}
                    className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-surface-muted/60"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-ink">{exc.title}</span>
                        <span className="rounded border bg-canvas px-1.5 py-0.5 text-[10px] text-ink-muted">
                          {exc.category}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">{exc.detail}</p>
                    </div>
                    <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  </Link>
                ))
              )}
            </div>
          </section>

          {/* Agent Work Ledger */}
          <section className="rounded-lg border bg-surface">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Recent Agent Work Ledger</h2>
              <span className="text-xs text-ink-muted">Verified execution records</span>
            </div>
            <div className="divide-y">
              {data.recent_ledger.length === 0 ? (
                <div className="p-5">
                  <EmptyPanel
                    title="No ledger entries yet"
                    description="Agent runs, approvals, and verified actions will appear here."
                  />
                </div>
              ) : (
                data.recent_ledger.map((item) => (
                  <div key={item.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-ink">{item.action}</span>
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                          {item.agent_name}
                        </span>
                        <span className="text-[10px] text-ink-muted">
                          Tier {item.permission_tier}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={item.status} />
                        <span className="text-[11px] text-ink-muted">
                          {formatRelativeTime(item.created_at)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">{item.result_summary}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Side panel: Integration Health */}
        <aside className="rounded-lg border bg-surface h-fit">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold text-ink">Integration Health</h2>
            <Link href="/integrations" className="text-xs font-medium text-accent hover:underline">
              Inspect all
            </Link>
          </div>
          <div className="divide-y">
            {data.integrations.map((intg) => (
              <div key={intg.provider} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-ink">{intg.display_name}</span>
                  <StatusBadge status={intg.status} />
                </div>
                {intg.last_error && (
                  <p className="mt-1 flex items-start gap-1 text-[11px] text-ink-muted">
                    <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{intg.last_error}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
