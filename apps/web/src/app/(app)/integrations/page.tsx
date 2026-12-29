"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Code2,
  CreditCard,
  FileSpreadsheet,
  Globe,
  HardDrive,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  NotebookPen,
  PhoneCall,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Unlink,
  Workflow,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError } from "@/lib/api";
import { connectGoogleWorkspaceFirebase } from "@/lib/firebase";
import type { IntegrationHealth } from "@/lib/types";
import { ErrorPanel, LoadingPanel } from "@/components/state-panels";

const GOOGLE_PROVIDERS = new Set(["google_gmail", "google_calendar", "google_drive"]);

interface BrandMeta {
  shortName: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  bg: string;
  fg: string;
  group: "google" | "communication" | "commerce" | "dev" | "sarvam";
  popular?: boolean;
}

const BRAND_MAP: Record<string, BrandMeta> = {
  google_gmail: {
    shortName: "Gmail",
    desc: "Read threads, draft replies & send emails with your approval.",
    icon: Mail,
    bg: "#FEECEB",
    fg: "#D93025",
    group: "google",
    popular: true,
  },
  google_calendar: {
    shortName: "Google Calendar",
    desc: "Check free slots, schedule follow-ups & sync reminders.",
    icon: Calendar,
    bg: "#E8F0FE",
    fg: "#1A73E8",
    group: "google",
    popular: true,
  },
  google_drive: {
    shortName: "Google Drive & Sheets",
    desc: "Export GST sheets, inventory logs & read uploaded docs.",
    icon: HardDrive,
    bg: "#E6F4EA",
    fg: "#137333",
    group: "google",
    popular: true,
  },
  whatsapp: {
    shortName: "WhatsApp Business",
    desc: "Send order updates, reminders & reply to customers.",
    icon: MessageCircle,
    bg: "#E7F8EE",
    fg: "#16A34A",
    group: "communication",
    popular: true,
  },
  slack: {
    shortName: "Slack",
    desc: "Post low-stock alerts, approval pings & daily summaries.",
    icon: MessageSquare,
    bg: "#F3E8F6",
    fg: "#611F69",
    group: "communication",
  },
  telephony: {
    shortName: "Phone Calling",
    desc: "Inbound & outbound AI voice calls with Sarvam Samvaad.",
    icon: PhoneCall,
    bg: "#FFF1EB",
    fg: "#C2411F",
    group: "communication",
  },
  razorpay: {
    shortName: "Razorpay & UPI",
    desc: "Generate payment links on invoices & track settlements.",
    icon: CreditCard,
    bg: "#E8EDFE",
    fg: "#1D4ED8",
    group: "commerce",
    popular: true,
  },
  shopify: {
    shortName: "Shopify",
    desc: "Keep products, stock counts & store orders in sync.",
    icon: ShoppingBag,
    bg: "#ECFDF5",
    fg: "#047857",
    group: "commerce",
  },
  notion: {
    shortName: "Notion",
    desc: "Sync SOPs, policies & meeting notes to Knowledge Base.",
    icon: NotebookPen,
    bg: "#F1F5F9",
    fg: "#0F172A",
    group: "dev",
    popular: true,
  },
  github: {
    shortName: "GitHub",
    desc: "Browse repos, draft issues & summarize pull requests.",
    icon: Code2,
    bg: "#F1F5F9",
    fg: "#111827",
    group: "dev",
  },
  linear: {
    shortName: "Linear & Jira",
    desc: "Turn voice notes into structured bugs & team tickets.",
    icon: Workflow,
    bg: "#EEF2FF",
    fg: "#4F46E5",
    group: "dev",
  },
  custom_mcp: {
    shortName: "Custom MCP",
    desc: "Connect any HTTPS MCP server or signed internal webhook.",
    icon: Globe,
    bg: "#E6F4FA",
    fg: "#0E7C90",
    group: "dev",
    popular: true,
  },
};

function getBrand(item: IntegrationHealth): BrandMeta {
  if (BRAND_MAP[item.provider]) return BRAND_MAP[item.provider];
  if (item.provider.startsWith("sarvam")) {
    return {
      shortName: item.display_name.replace(/^Sarvam\s+/i, ""),
      desc:
        typeof item.meta?.model === "string"
          ? `Connected live on model ${item.meta.model}.`
          : "Core Sarvam AI engine active on backend.",
      icon: Sparkles,
      bg: "#FFF0E9",
      fg: "#C7441B",
      group: "sarvam",
    };
  }
  return {
    shortName: item.display_name,
    desc: item.category.replaceAll("_", " "),
    icon: FileSpreadsheet,
    bg: "#F3F4F6",
    fg: "#374151",
    group: "dev",
  };
}

const FILTER_TABS = [
  { id: "popular", label: "Recommended" },
  { id: "all", label: "All" },
  { id: "google", label: "Google" },
  { id: "communication", label: "Messaging" },
  { id: "commerce", label: "Payments & Store" },
  { id: "dev", label: "Work & MCP" },
  { id: "sarvam", label: "Sarvam AI" },
] as const;

export default function IntegrationsPage() {
  const { activeWorkspace, firebaseLogin } = useAuth();
  const [items, setItems] = useState<IntegrationHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("popular");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<IntegrationHealth | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [mcpName, setMcpName] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");

  // Live Google Workspace action states (short-lived OAuth token kept in sessionStorage only)
  const [gToken, setGToken] = useState<string>("");
  const [gmailMsgs, setGmailMsgs] = useState<
    Array<{ id: string; from: string; subject: string; date: string; snippet: string }>
  >([]);
  const [calTitle, setCalTitle] = useState("Payment reminder — Supplier");
  const [calStart, setCalStart] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [calLink, setCalLink] = useState<string | null>(null);
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem("nexora_google_token") || "";
      if (saved) setGToken(saved);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<IntegrationHealth[]>("/api/v1/integrations");
      setItems(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load connectors.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isConnected = (item: IntegrationHealth) =>
    item.status === "live" || Boolean(item.meta?.connected);

  const handleConnect = async (item: IntegrationHealth) => {
    if (!GOOGLE_PROVIDERS.has(item.provider)) {
      setSelected(item);
      setNotice(null);
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      // Pop up real Google OAuth consent (Gmail, Calendar & Drive/Sheets scopes) via Firebase!
      const grant = await connectGoogleWorkspaceFirebase();
      setGToken(grant.accessToken);
      try {
        window.sessionStorage.setItem("nexora_google_token", grant.accessToken);
      } catch {
        // Ignore storage errors
      }
      // Always auto-heal / establish owner workspace using the verified Firebase ID token
      // so stale sessions or container restarts never show "Workspace membership not found".
      if (!activeWorkspace || activeWorkspace.is_demo) {
        await firebaseLogin(grant.idToken);
      }
      try {
        await apiRequest("/api/v1/integrations/google/firebase-connect", {
          method: "POST",
          body: JSON.stringify({ email: grant.email, scopes: grant.scopes }),
        });
      } catch (connectErr) {
        if (connectErr instanceof ApiError && (connectErr.status === 401 || connectErr.status === 403)) {
          await firebaseLogin(grant.idToken);
          await apiRequest("/api/v1/integrations/google/firebase-connect", {
            method: "POST",
            body: JSON.stringify({ email: grant.email, scopes: grant.scopes }),
          });
        } else {
          throw connectErr;
        }
      }
      await load();
      setNotice(`Connected Gmail, Calendar & Sheets for ${grant.email || "your Google account"}!`);
      setSelected(item);
    } catch (err) {
      setSelected(item);
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not connect Google Workspace.";
      if (!msg.includes("popup-closed-by-user")) {
        setNotice(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async (item: IntegrationHealth) => {
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest(`/api/v1/integrations/${encodeURIComponent(item.provider)}/disconnect`, {
        method: "POST",
      });
      if (GOOGLE_PROVIDERS.has(item.provider)) {
        setGToken("");
        setGmailMsgs([]);
        setCalLink(null);
        setSheetUrl(null);
        try {
          window.sessionStorage.removeItem("nexora_google_token");
        } catch {
          // Ignore storage errors
        }
      }
      await load();
      setSelected(null);
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : "Could not disconnect.");
    } finally {
      setBusy(false);
    }
  };

  const runGmailInbox = async () => {
    setActionBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{
        messages: Array<{ id: string; from: string; subject: string; date: string; snippet: string }>;
      }>("/api/v1/integrations/gmail/inbox?max_results=5", {
        headers: { "X-Google-Access-Token": gToken },
      });
      setGmailMsgs(res.messages);
      if (res.messages.length === 0) setNotice("Inbox fetched — no recent messages found.");
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : "Could not load Gmail inbox.");
    } finally {
      setActionBusy(false);
    }
  };

  const runCalendarEvent = async () => {
    setActionBusy(true);
    setNotice(null);
    setCalLink(null);
    try {
      const res = await apiRequest<{ html_link: string; summary: string }>(
        "/api/v1/integrations/calendar/event",
        {
          method: "POST",
          headers: { "X-Google-Access-Token": gToken },
          body: JSON.stringify({
            summary: calTitle.trim() || "NEXORA Reminder",
            start_iso: new Date(calStart).toISOString(),
          }),
        }
      );
      setCalLink(res.html_link);
      setNotice(`Created real Google Calendar event: "${res.summary}"`);
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : "Could not create Calendar event.");
    } finally {
      setActionBusy(false);
    }
  };

  const runSheetsExport = async () => {
    setActionBusy(true);
    setNotice(null);
    setSheetUrl(null);
    try {
      const res = await apiRequest<{
        spreadsheet_url: string;
        counts: { invoices: number; products: number; khata: number };
      }>("/api/v1/integrations/sheets/export", {
        method: "POST",
        headers: { "X-Google-Access-Token": gToken },
      });
      setSheetUrl(res.spreadsheet_url);
      setNotice(
        `Exported live Google Sheet (${res.counts.invoices} bills, ${res.counts.products} products, ${res.counts.khata} khata)!`
      );
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : "Could not export Google Sheet.");
    } finally {
      setActionBusy(false);
    }
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const brand = getBrand(item);
      const tabOk =
        activeTab === "all"
          ? true
          : activeTab === "popular"
            ? Boolean(brand.popular)
            : brand.group === activeTab;
      const qOk =
        !q ||
        brand.shortName.toLowerCase().includes(q) ||
        brand.desc.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q);
      return tabOk && qOk;
    });
  }, [activeTab, items, query]);

  const connectedCount = useMemo(
    () => items.filter((i) => isConnected(i)).length,
    [items]
  );

  if (loading) return <LoadingPanel label="Loading connectors..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Clean Claude-style Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-bold tracking-tight text-ink"
            style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
          >
            Connectors
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Connect tools so NEXORA can read, draft, and act with your approval.{" "}
            <span className="font-semibold text-ink">{connectedCount} active</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomModal(true)}
          className="inline-flex items-center gap-1.5 rounded-full border bg-surface px-4 py-2 text-xs font-semibold text-ink transition hover:bg-surface-muted"
        >
          <Plus className="h-3.5 w-3.5" /> Add custom connector
        </button>
      </div>

      {/* Minimal Search + Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === t.id
                  ? "bg-ink text-canvas"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 rounded-full border bg-surface px-3.5 py-1.5 sm:w-64">
          <Search className="h-3.5 w-3.5 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search connectors…"
            className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-ink-muted"
          />
        </div>
      </div>

      {/* Sleek Claude/Cowork App Cards Grid */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => {
          const brand = getBrand(item);
          const Icon = brand.icon;
          const active = isConnected(item);
          const isGoogle = GOOGLE_PROVIDERS.has(item.provider);
          return (
            <article
              key={item.provider}
              onClick={() => {
                setSelected(item);
                setNotice(null);
              }}
              className="group flex cursor-pointer flex-col justify-between rounded-2xl border bg-surface p-4 transition duration-150 hover:border-ink/25 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: brand.bg, color: brand.fg }}
                >
                  <Icon className="h-5 w-5" />
                </span>

                {active ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="h-3 w-3" /> Connected
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleConnect(item);
                    }}
                    className="rounded-full border bg-canvas px-3 py-1 text-[11px] font-semibold text-ink transition hover:bg-ink hover:text-canvas"
                  >
                    {isGoogle ? "Connect" : "Setup"}
                  </button>
                )}
              </div>

              <div className="mt-3.5">
                <h2 className="text-sm font-semibold text-ink">{brand.shortName}</h2>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                  {brand.desc}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      {/* Right Slide-Over Details & Connect Drawer */}
      {selected && (() => {
        const brand = getBrand(selected);
        const Icon = brand.icon;
        const active = isConnected(selected);
        const isGoogle = GOOGLE_PROVIDERS.has(selected.provider);
        return (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
            onClick={() => setSelected(null)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-md flex-col border-l bg-surface shadow-2xl"
            >
              <div className="flex items-start justify-between border-b p-5">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-11 w-11 items-center justify-center rounded-xl"
                    style={{ backgroundColor: brand.bg, color: brand.fg }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-ink">{brand.shortName}</h3>
                    <p className="text-xs text-ink-muted">
                      {active ? "Connected & ready" : "Not connected yet"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-full p-1.5 text-ink-muted hover:bg-surface-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
                <p className="text-sm leading-relaxed text-ink-muted">{brand.desc}</p>

                {notice && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-ink">
                    {notice}
                  </div>
                )}

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    What NEXORA can do
                  </p>
                  <ul className="space-y-1.5">
                    {selected.supported_actions.map((a) => (
                      <li
                        key={a}
                        className="flex items-center gap-2 rounded-lg border bg-canvas px-3 py-2 text-ink"
                      >
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        <span>{a.replaceAll("_", " ")}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Real Live Google Workspace Actions */}
                {active && isGoogle && (
                  <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-ink">Run live action</p>
                      {!gToken && (
                        <button
                          type="button"
                          onClick={() => void handleConnect(selected)}
                          className="text-[11px] font-semibold text-accent hover:underline"
                        >
                          Refresh token
                        </button>
                      )}
                    </div>

                    {selected.provider === "google_gmail" && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={actionBusy || !gToken}
                          onClick={() => void runGmailInbox()}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-[11px] font-semibold text-canvas disabled:opacity-50"
                        >
                          {actionBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                          Load Real Gmail Inbox (5 latest)
                        </button>
                        {gmailMsgs.map((m) => (
                          <div key={m.id} className="rounded-lg border bg-surface p-2 text-[11px]">
                            <p className="truncate font-semibold text-ink">{m.subject}</p>
                            <p className="truncate text-[10px] text-ink-muted">{m.from}</p>
                            <p className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">{m.snippet}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {selected.provider === "google_calendar" && (
                      <div className="space-y-2">
                        <input
                          value={calTitle}
                          onChange={(e) => setCalTitle(e.target.value)}
                          placeholder="Reminder title"
                          className="w-full rounded-lg border bg-surface px-2.5 py-1.5 text-ink"
                        />
                        <input
                          type="datetime-local"
                          value={calStart}
                          onChange={(e) => setCalStart(e.target.value)}
                          className="w-full rounded-lg border bg-surface px-2.5 py-1.5 text-ink"
                        />
                        <button
                          type="button"
                          disabled={actionBusy || !gToken}
                          onClick={() => void runCalendarEvent()}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-[11px] font-semibold text-canvas disabled:opacity-50"
                        >
                          {actionBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                          Create Real Calendar Reminder
                        </button>
                        {calLink && (
                          <a
                            href={calLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                          >
                            Open in Google Calendar ↗
                          </a>
                        )}
                      </div>
                    )}

                    {selected.provider === "google_drive" && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={actionBusy || !gToken}
                          onClick={() => void runSheetsExport()}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-[11px] font-semibold text-canvas disabled:opacity-50"
                        >
                          {actionBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                          Export Invoices, Stock &amp; Khata to Google Sheet
                        </button>
                        {sheetUrl && (
                          <a
                            href={sheetUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                          >
                            Open Live Google Sheet ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {!active && (
                  <div className="rounded-xl border bg-canvas p-3.5 space-y-1.5">
                    <p className="font-semibold text-ink">Honest setup status</p>
                    <p className="text-ink-muted">
                      {selected.last_error || "Server credentials required before connecting."}
                    </p>
                    {isGoogle && (
                      <p className="pt-1 text-[11px] text-ink-muted">
                        One Google OAuth client connects <strong>Gmail + Calendar + Drive</strong>{" "}
                        together. Redirect URI:{" "}
                        <code className="break-all font-mono text-ink">
                          /api/v1/integrations/google/callback
                        </code>
                      </p>
                    )}
                  </div>
                )}

                {selected.scopes.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Permissions / Scopes
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selected.scopes.map((sc) => (
                        <span
                          key={sc}
                          className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] text-ink-muted"
                        >
                          {sc.replace("https://www.googleapis.com/auth/", "")}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t p-4">
                {isGoogle ? (
                  active ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDisconnect(selected)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold text-ink hover:bg-surface-muted"
                    >
                      <Unlink className="h-3.5 w-3.5" /> Disconnect Google Workspace
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConnect(selected)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-canvas hover:opacity-90"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      Connect with Google
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="w-full rounded-full border px-4 py-2.5 text-xs font-semibold text-ink hover:bg-surface-muted"
                  >
                    {active ? "Active on Server" : "Close"}
                  </button>
                )}
              </div>
            </aside>
          </div>
        );
      })()}

      {/* Custom MCP Modal */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowCustomModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">Add custom MCP connector</h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="rounded-full p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-ink-muted">
              Just like Claude &amp; Sarvam Cowork, plug in any remote MCP server URL. (Custom MCP
              persistence &amp; OAuth verification is queued for the next backend release.)
            </p>
            <div className="space-y-2.5 text-xs">
              <input
                value={mcpName}
                onChange={(e) => setMcpName(e.target.value)}
                placeholder="Connector name (e.g. Company ERP)"
                className="w-full rounded-xl border bg-canvas px-3 py-2 text-ink outline-none"
              />
              <input
                value={mcpUrl}
                onChange={(e) => setMcpUrl(e.target.value)}
                placeholder="https://mcp.yourcompany.com/sse"
                className="w-full rounded-xl border bg-canvas px-3 py-2 font-mono text-ink outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="rounded-full border px-4 py-1.5 text-xs font-semibold text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCustomModal(false);
                  setMcpName("");
                  setMcpUrl("");
                }}
                className="rounded-full bg-ink px-4 py-1.5 text-xs font-semibold text-canvas"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
