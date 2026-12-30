"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  CloudSun,
  Copy,
  FileUp,
  ImagePlus,
  Loader2,
  Mic,
  MonitorUp,
  Package,
  Receipt,
  Sparkles,
  Store,
  Trash2,
  Video,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { LiveActionButtons } from "@/components/live-action-buttons";
import { StudioBillCard } from "@/components/studio-bill-card";
import { StudioProductScanCard } from "@/components/studio-product-scan-card";
import { StudioStoreArtifact } from "@/components/studio-store-artifact";
import {
  STUDIO_LANGUAGES,
  useLiveAssistant,
} from "@/components/live-assistant-provider";
import { VoiceOrb } from "@/components/voice-orb";

const WORKSPACE_STARTERS = [
  {
    label: "Build my storefront",
    prompt: "Meri organic kirana store ki website bana do — sage green theme, 30 min delivery",
    icon: Store,
  },
  {
    label: "Add product to inventory",
    prompt: "Ek naya product add kar do — Maggi Noodles 14 rupaye, qty 25",
    icon: Package,
  },
  {
    label: "Create a GST bill",
    prompt: "Ramesh ko 5 biscuit 10 rupaye aur 2 tel 140 rupaye ka bill bana do",
    icon: Receipt,
  },
  {
    label: "Live sales & weather",
    prompt: "Aaj ki total sale aur low stock kitna hai?",
    icon: CloudSun,
  },
];

export default function AskNexoraPage() {
  const { activeWorkspace } = useAuth();
  const {
    liveActive,
    liveMode,
    orbState,
    audioLevel,
    heardSpeech,
    selectedLang,
    lastArtifact,
    savedHistory,
    error,
    analyzing,
    setSelectedLang,
    startCall,
    switchMode,
    endCall,
    interruptAndListen,
    runVoicePrompt,
    analyzeImageFile,
    uploadKnowledgeDoc,
    clearHistory,
    replayText,
    clearError,
  } = useLiveAssistant();

  const [textInput, setTextInput] = useState("");
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [messages, setMessages] = useState<
    Array<{
      id: string;
      role: "user" | "assistant";
      text: string;
      detail?: string | null;
      code?: string | null;
      badge?: string;
    }>
  >([]);

  const imgRef = useRef<HTMLInputElement | null>(null);
  const docRef = useRef<HTMLInputElement | null>(null);
  const lastSeenIdRef = useRef<string | null>(null);
  const hydratedRef = useRef(false);

  // Hydrate full conversation thread from saved DB history on login/load (like ChatGPT/Claude!)
  React.useEffect(() => {
    if (hydratedRef.current || savedHistory.length === 0) return;
    hydratedRef.current = true;
    const ordered = [...savedHistory].slice(0, 30).reverse();
    const loaded: typeof messages = [];
    for (const h of ordered) {
      if (h.transcript) {
        loaded.push({ id: `hu-${h.id}`, role: "user", text: h.transcript });
      }
      if (h.reply_text) {
        loaded.push({
          id: `ha-${h.id}`,
          role: "assistant",
          text: h.reply_text,
          badge:
            h.direction === "studio_video"
              ? "Saved · Video"
              : h.direction === "studio_text"
                ? "Saved · Chat"
                : "Saved · Voice",
        });
      }
    }
    setMessages(loaded);
  }, [savedHistory]);

  // Keep local chat thread synced with live voice / camera / screen turns!
  React.useEffect(() => {
    if (!lastArtifact || lastArtifact.id === lastSeenIdRef.current) return;
    lastSeenIdRef.current = lastArtifact.id;
    hydratedRef.current = true;
    setMessages((prev) => [
      ...prev.slice(-30),
      { id: `u-${lastArtifact.id}`, role: "user", text: lastArtifact.userText || "Voice turn" },
      {
        id: `a-${lastArtifact.id}`,
        role: "assistant",
        text: lastArtifact.replyText,
        detail: lastArtifact.detailText,
        code: lastArtifact.codeBlock,
        badge: lastArtifact.badge,
      },
    ]);
  }, [lastArtifact]);

  const handleSend = async (promptOverride?: string) => {
    const clean = (promptOverride ?? textInput).trim();
    if (!clean) return;
    setTextInput("");
    setSending(true);
    try {
      await runVoicePrompt(clean);
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const shopPath = `/store/${activeWorkspace?.workspace_slug || "kaveri-retail-demo"}`;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-4xl flex-col gap-4">
      <input
        ref={imgRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void analyzeImageFile(f);
        }}
      />
      <input
        ref={docRef}
        type="file"
        accept=".txt,.md,.markdown,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void uploadKnowledgeDoc(f);
        }}
      />

      {/* Unified Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-surface px-4 py-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#D94E2A]">
            <Sparkles className="h-3.5 w-3.5" /> Unified Chat + Voice Studio
          </p>
          <h1
            className="text-lg font-bold tracking-tight text-ink"
            style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
          >
            Ask NEXORA — {activeWorkspace?.workspace_name || "Your Workspace"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Language"
            value={selectedLang.label}
            onChange={(e) => {
              const found = STUDIO_LANGUAGES.find((l) => l.label === e.target.value);
              if (found) setSelectedLang(found);
            }}
            className="rounded-full border bg-canvas px-3 py-1 text-xs font-semibold text-ink"
          >
            {STUDIO_LANGUAGES.map((l) => (
              <option key={l.label} value={l.label}>
                {l.label}
              </option>
            ))}
          </select>
          <Link
            href={shopPath}
            className="inline-flex items-center gap-1 rounded-full border bg-canvas px-3 py-1 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            My Shop <ArrowUpRight className="h-3 w-3" />
          </Link>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                hydratedRef.current = true;
                void clearHistory();
              }}
              className="inline-flex items-center gap-1 rounded-full border bg-canvas px-3 py-1 text-xs font-semibold text-ink-muted hover:text-red-500"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={clearError} className="font-bold">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Unified Conversation + Voice Stage */}
      <div className="flex flex-1 flex-col rounded-2xl border bg-surface">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-5 py-6 text-center">
              <VoiceOrb
                state={analyzing || sending ? "thinking" : orbState}
                level={audioLevel}
                heardSpeech={heardSpeech}
                onClick={() => interruptAndListen()}
              />
              <div className="space-y-1">
                <h2
                  className="text-xl font-bold text-ink sm:text-2xl"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Speak, type, snap, or share screen
                </h2>
                <p className="mx-auto max-w-md text-xs text-ink-muted">
                  Everything stays synced with{" "}
                  <strong>{activeWorkspace?.workspace_name || "your workspace"}</strong> — build
                  stores, add real SKUs to inventory, create GST bills, or solve live screen tasks.
                </p>
              </div>
              <div className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                {WORKSPACE_STARTERS.map((s) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => void handleSend(s.prompt)}
                      className="flex items-start gap-3 rounded-xl border bg-canvas p-3 text-left transition hover:border-[#D94E2A]/60"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D94E2A]/12 text-[#D94E2A]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">{s.label}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">
                          &ldquo;{s.prompt}&rdquo;
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] space-y-2 rounded-2xl px-4 py-3 text-sm sm:max-w-[78%] ${
                      m.role === "user"
                        ? "rounded-br-sm bg-[#D94E2A] text-white"
                        : "rounded-bl-sm border bg-canvas text-ink"
                    }`}
                  >
                    {m.badge && (
                      <span className="inline-block rounded-full bg-[#D94E2A]/15 px-2 py-0.5 text-[10px] font-bold text-[#D94E2A]">
                        {m.badge}
                      </span>
                    )}
                    <p className="leading-relaxed">{m.text}</p>
                    {m.detail && (
                      <div className="whitespace-pre-wrap rounded-xl border bg-surface p-3 text-xs leading-relaxed text-ink-muted">
                        {m.detail}
                      </div>
                    )}
                    {m.code && (
                      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F131A]">
                        <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10px] font-bold text-emerald-300">
                          <span>Code Solution</span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(m.code!)}
                            className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-white hover:bg-white/20"
                          >
                            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                            {copied ? "Copied" : "Copy"}
                          </button>
                        </div>
                        <pre className="max-h-60 overflow-auto p-3 font-mono text-[11px] text-emerald-100">
                          {m.code}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {(sending || analyzing || orbState === "thinking") && (
                <div className="inline-flex items-center gap-2 rounded-full border bg-canvas px-4 py-2 text-xs text-ink-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E2A]" /> Working with
                  Sarvam AI…
                </div>
              )}
              {lastArtifact?.storeArtifact && (
                <div className="max-w-[92%] rounded-2xl border bg-white sm:max-w-[80%]">
                  <StudioStoreArtifact
                    config={lastArtifact.storeArtifact.config}
                    storefrontPath={lastArtifact.storeArtifact.storefrontPath}
                  />
                </div>
              )}
              {lastArtifact?.bill && (
                <div className="max-w-[92%] sm:max-w-[80%]">
                  <StudioBillCard
                    mode={lastArtifact.bill.mode}
                    data={lastArtifact.bill.data}
                    onSaved={(invNo, totalInr) => {
                      replayText(`Saved invoice ${invNo} for ₹${totalInr.toFixed(0)}.`, "en-IN");
                    }}
                  />
                </div>
              )}
              {lastArtifact?.productScan && (
                <div className="max-w-[92%] sm:max-w-[80%]">
                  <StudioProductScanCard
                    scan={lastArtifact.productScan}
                    previewUrl={lastArtifact.previewUrl}
                    shopSlug={activeWorkspace?.workspace_slug || "kaveri-retail-demo"}
                    onSaved={(name) => replayText(`Saved ${name} to inventory!`, "en-IN")}
                  />
                </div>
              )}
              {lastArtifact?.khataSaved && (
                <Link
                  href="/vyapar"
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  Ledger saved: {lastArtifact.khataSaved.party_name} · ₹
                  {lastArtifact.khataSaved.amount_inr} → Admin Access
                </Link>
              )}
              {lastArtifact?.actionDraft && (
                <div className="max-w-[88%] sm:max-w-[78%]">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Run Real Action — {lastArtifact.actionDraft.title}
                  </p>
                  <LiveActionButtons draft={lastArtifact.actionDraft} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Same Studio Action Dock + Chat Input Bar! */}
        <div className="space-y-2 border-t p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (liveActive ? endCall() : void startCall("voice"))}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white ${
                liveActive ? "bg-red-600" : "bg-[#D94E2A] hover:opacity-95"
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {liveActive ? "End Live Call" : "Live Voice"}
            </button>
            <button
              type="button"
              onClick={() => void switchMode("camera")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                liveActive && liveMode === "camera"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "bg-canvas text-ink hover:bg-surface-muted"
              }`}
            >
              <Video className="h-3.5 w-3.5" /> Camera
            </button>
            <button
              type="button"
              onClick={() => void switchMode("screen")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                liveActive && liveMode === "screen"
                  ? "border-sky-600 bg-sky-600 text-white"
                  : "bg-canvas text-ink hover:bg-surface-muted"
              }`}
            >
              <MonitorUp className="h-3.5 w-3.5" /> Share Screen
            </button>
            <button
              type="button"
              onClick={() => imgRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#D94E2A]" /> Photo / Bill
            </button>
            <button
              type="button"
              onClick={() => docRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              <FileUp className="h-3.5 w-3.5 text-amber-500" /> Upload Doc
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-center gap-2 rounded-full border bg-canvas px-3 py-1.5"
          >
            <input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ask by text, paste code, build a store, add products, or bill…"
              className="min-w-0 flex-1 bg-transparent px-1.5 py-1.5 text-sm text-ink outline-none placeholder:text-ink-muted"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || sending}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D94E2A] text-white transition hover:opacity-95 disabled:opacity-40"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
