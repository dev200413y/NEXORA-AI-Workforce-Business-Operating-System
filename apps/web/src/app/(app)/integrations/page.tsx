"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  PlugZap,
  Search,
  Unlink,
} from "lucide-react";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { IntegrationHealth } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { ErrorPanel, LoadingPanel } from "@/components/state-panels";

const GOOGLE_PROVIDERS = new Set(["google_gmail", "google_calendar", "google_drive"]);

const CATEGORY_LABELS: Record<string, string> = {
  all: "All Connectors",
  sarvam: "Sarvam AI",
  google_workspace: "Google Workspace",
  communication: "Communication",
  commerce: "Commerce & UPI",
  productivity: "Productivity",
  engineering: "Engineering",
  automation: "MCP & Webhooks",
  voice: "Voice / Calling",
};

function groupKey(item: IntegrationHealth): string {
  if (item.provider.startsWith("sarvam")) return "sarvam";
  if (GOOGLE_PROVIDERS.has(item.provider)) return "google_workspace";
  return item.category || "other";
}

export default function IntegrationsPage() {
  const [items, setItems] = useState<IntegrationHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showGoogleGuide, setShowGoogleGuide] = useState(false);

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

  const handleConnectGoogle = async (provider: string) => {
    setBusyProvider(provider);
    setNotice(null);
    setShowGoogleGuide(false);
    try {
      const res = await apiRequest<{ auth_url: string }>("/api/v1/integrations/google/start");
      if (res.auth_url) {
        window.location.href = res.auth_url;
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "google_oauth_not_configured") {
        setShowGoogleGuide(true);
        setNotice(err.message);
      } else {
        setNotice(err instanceof ApiError ? err.message : "Could not start Google OAuth.");
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const handleDisconnect = async (provider: string) => {
    setBusyProvider(provider);
    setNotice(null);
    try {
      await apiRequest(`/api/v1/integrations/${encodeURIComponent(provider)}/disconnect`, {
        method: "POST",
      });
      setNotice(`Disconnected ${provider} cleanly.`);
      await load();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : "Could not disconnect.");
    } finally {
      setBusyProvider(null);
    }
  };

  const categories = useMemo(() => {
    const keys = new Set<string>(["all"]);
    items.forEach((it) => keys.add(groupKey(it)));
    return Array.from(keys);
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const catOk = category === "all" || groupKey(item) === category;
      const qOk =
        !q ||
        item.display_name.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q) ||
        item.supported_actions.some((a) => a.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [category, items, query]);

  const googleConnected = items.some(
    (it) =>
      it.provider === "google_gmail" &&
      (it.status === "live" || Boolean(it.meta?.connected))
  );

  if (loading) return <LoadingPanel label="Checking registered connectors..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      {/* Header + Featured Gmail / Google Suite Connect Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            Connectors &amp; Adapter Health
          </h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Honest status for Sarvam AI + external agent connectors (Gmail, Calendar, Drive,
            WhatsApp, Slack, Razorpay, Shopify, Notion, GitHub, Linear &amp; Custom MCP).
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            googleConnected
              ? void handleDisconnect("google_gmail")
              : void handleConnectGoogle("google_gmail")
          }
          disabled={busyProvider !== null}
          className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition ${
            googleConnected
              ? "border bg-surface text-ink hover:bg-surface-muted"
              : "bg-accent text-white hover:opacity-90"
          }`}
        >
          {busyProvider === "google_gmail" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : googleConnected ? (
            <Unlink className="h-3.5 w-3.5" />
          ) : (
            <Mail className="h-3.5 w-3.5" />
          )}
          {googleConnected ? "Disconnect Google Suite" : "Connect Gmail, Calendar & Drive"}
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border border-accent/35 bg-accent/10 px-4 py-3 text-xs text-ink">
          <p className="font-semibold">{notice}</p>
          {showGoogleGuide && (
            <div className="mt-2 space-y-1 text-ink-muted">
              <p>1. Google Cloud Console → APIs &amp; Services → Enable <strong>Gmail API</strong>, <strong>Calendar API</strong> &amp; <strong>Drive API</strong>.</p>
              <p>2. Create an OAuth 2.0 Web Client with redirect URI: <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink">https://&lt;your-backend&gt;/api/v1/integrations/google/callback</code></p>
              <p>3. Add <code className="font-mono text-ink">GOOGLE_CLIENT_ID</code>, <code className="font-mono text-ink">GOOGLE_CLIENT_SECRET</code>, and <code className="font-mono text-ink">GOOGLE_REDIRECT_URI</code> to AWS ECS env vars — then click Connect again!</p>
            </div>
          )}
        </div>
      )}

      {/* Search + Category Pills */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-md border bg-surface px-3 py-2">
          <Search className="h-4 w-4 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search connectors (Gmail, Slack, Razorpay, MCP…)"
            className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-ink-muted"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                category === cat
                  ? "bg-accent text-white"
                  : "border bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              {CATEGORY_LABELS[cat] || cat}
            </button>
          ))}
        </div>
      </div>

      {/* Connector Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((item) => {
          const isGoogle = GOOGLE_PROVIDERS.has(item.provider);
          const isLive = item.status === "live";
          const isConnected = isGoogle && (isLive || Boolean(item.meta?.connected));
          return (
            <div key={item.provider} className="flex flex-col justify-between rounded-lg border bg-surface p-4 space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-canvas text-accent">
                      {item.provider === "google_gmail" ? (
                        <Mail className="h-4 w-4" />
                      ) : isConnected || isLive ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <PlugZap className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">{item.display_name}</p>
                      <p className="text-[11px] uppercase tracking-wider text-ink-muted">
                        {(CATEGORY_LABELS[groupKey(item)] || item.category).toUpperCase()} •{" "}
                        {item.provider}
                      </p>
                    </div>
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
              </div>

              <div className="flex items-center justify-between border-t pt-2.5 text-[10px] text-ink-muted">
                <span>Checked {formatRelativeTime(item.checked_at)}</span>
                {isGoogle ? (
                  isConnected ? (
                    <button
                      type="button"
                      disabled={busyProvider !== null}
                      onClick={() => void handleDisconnect(item.provider)}
                      className="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-surface-muted"
                    >
                      <Unlink className="h-3 w-3" /> Disconnect
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyProvider !== null}
                      onClick={() => void handleConnectGoogle(item.provider)}
                      className="inline-flex items-center gap-1 rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                    >
                      <Link2 className="h-3 w-3" /> Connect
                    </button>
                  )
                ) : item.provider === "custom_mcp" ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                    <ExternalLink className="h-3 w-3" /> MCP / Webhook Ready
                  </span>
                ) : !isLive ? (
                  <span className="text-[11px] font-medium text-ink-muted">Add env key</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
