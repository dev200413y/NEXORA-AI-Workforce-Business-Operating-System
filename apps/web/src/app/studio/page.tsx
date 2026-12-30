"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  Check,
  Clock,
  CloudSun,
  Copy,
  ExternalLink,
  FileUp,
  Globe2,
  History,
  ImagePlus,
  ListChecks,
  Mic,
  MonitorUp,
  Package,
  Receipt,
  Sparkles,
  Store,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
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
import { StudioLoginModal } from "@/components/studio-login-modal";
import { VoiceOrb } from "@/components/voice-orb";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { ActionTask, Paginated } from "@/lib/types";

const QUICK_COMMANDS = [
  {
    label: "Build Live Store",
    tag: "glm5.3-flash",
    prompt: "Meri organic kirana store ki website bana do — sage green theme, 30 min delivery",
    hint: "Auto-opens themed live shop",
    icon: Store,
    tint: "bg-[#E7F5EE] text-[#1F6A47]",
  },
  {
    label: "Live Inventory",
    tag: "Overlay + DB",
    prompt: "Inventory dikhao",
    hint: "Opens Inventory with voice live",
    icon: Package,
    tint: "bg-[#FFF1EB] text-[#C2411F]",
  },
  {
    label: "Voice GST Bill",
    tag: "Live Merge",
    prompt: "Ramesh ko 5 biscuit 10 rupaye aur 2 tel 140 rupaye ka bill bana do",
    hint: "Editable GST bill card",
    icon: Receipt,
    tint: "bg-[#E6F4FA] text-[#0E7C90]",
  },
  {
    label: "Live Web Lookup",
    tag: "Real-Time",
    prompt: "Delhi mein abhi weather kitna hai?",
    hint: "Live web data spoken aloud",
    icon: CloudSun,
    tint: "bg-[#FEF3DF] text-[#9A5B13]",
  },
];

export default function NexoraStudioPage() {
  const { loading, user, activeWorkspace, demoLogin } = useAuth();
  const autoDemoAttemptedRef = useRef(false);

  const {
    liveActive,
    liveMode,
    orbState,
    speakBack,
    audioLevel,
    heardSpeech,
    selectedLang,
    lastArtifact,
    savedHistory,
    historyLoading,
    error,
    analyzing,
    setSelectedLang,
    setSpeakBack,
    startCall,
    switchMode,
    endCall,
    interruptAndListen,
    runVoicePrompt,
    analyzeImageFile,
    uploadKnowledgeDoc,
    refreshHistory,
    clearHistory,
    replayText,
    openPopOut,
    clearError,
  } = useLiveAssistant();

  const [tasks, setTasks] = useState<ActionTask[]>([]);
  const [tasksDrawerOpen, setTasksDrawerOpen] = useState(false);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const loadTasks = useCallback(async () => {
    try {
      const res = await apiRequest<Paginated<ActionTask>>("/api/v1/studio/tasks");
      setTasks(res.items);
    } catch {
      // Unauthenticated handled gracefully
    }
  }, []);

  const lastLoadedWsRef = useRef<string | null>(null);

  useEffect(() => {
    if (!loading && !user && !autoDemoAttemptedRef.current) {
      autoDemoAttemptedRef.current = true;
      void demoLogin("retail").catch(() => {});
      return;
    }
    if (user && activeWorkspace?.workspace_id && lastLoadedWsRef.current !== activeWorkspace.workspace_id) {
      lastLoadedWsRef.current = activeWorkspace.workspace_id;
      void loadTasks();
    }
  }, [loading, user, activeWorkspace?.workspace_id, demoLogin, loadTasks]);

  const markDone = async (id: string) => {
    try {
      await apiRequest(`/api/v1/studio/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "done" }),
      });
      await loadTasks();
    } catch (err) {
      clearError();
      console.error(err instanceof ApiError ? err.message : "Update failed.");
    }
  };

  const handleCopyCode = async () => {
    if (!lastArtifact?.codeBlock) return;
    try {
      await navigator.clipboard.writeText(lastArtifact.codeBlock);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const shopHref = `/store/${activeWorkspace?.workspace_slug || "kaveri-retail-demo"}`;

  return (
    <div
      className="relative flex min-h-[100dvh] flex-col overflow-x-clip bg-[#FAF5F0] text-[#1D1614]"
      style={{ fontFamily: 'var(--font-devanagari), system-ui, -apple-system, "Segoe UI", sans-serif' }}
    >
      {/* Ambient spatial background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          backgroundImage: [
            "radial-gradient(circle at 50% 18%, rgba(217,78,42,0.13) 0%, transparent 44%)",
            "radial-gradient(circle at 86% 24%, rgba(14,124,144,0.10) 0%, transparent 38%)",
            "radial-gradient(circle at 14% 78%, rgba(45,106,79,0.09) 0%, transparent 40%)",
            "radial-gradient(rgba(90,65,55,0.07) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "auto, auto, auto, 26px 26px",
        }}
      />

      {/* Hidden File Pickers (Pure voice & media — zero text chat input) */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void analyzeImageFile(file);
        }}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".txt,.md,.markdown,.csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void uploadKnowledgeDoc(file);
        }}
      />

      {/* Floating Glass Header */}
      <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 rounded-2xl border border-[#E7D8CF]/90 bg-white/75 px-3 shadow-[0_8px_30px_-18px_rgba(20,17,16,0.22)] backdrop-blur-xl sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href="/" className="flex items-center gap-2">
              <span className="h-8 w-8 overflow-hidden rounded-xl border border-[#E9DCD5] bg-[#FBF7F4] shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/nexora-hero-bot.jpg"
                  alt="NEXORA"
                  className="h-full w-full object-cover"
                />
              </span>
              <span
                className="text-base font-extrabold tracking-tight text-[#141110] sm:text-lg"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                NEXORA
              </span>
            </Link>

            <label className="inline-flex items-center gap-1 rounded-full border border-[#E3CFC4] bg-[#FFFBF8] px-2.5 py-1 text-[11px] font-bold text-[#4C3A34]">
              <Globe2 className="h-3 w-3 text-[#D94E2A]" />
              <select
                id="studio-language-select"
                name="language"
                aria-label="Language"
                value={selectedLang.label}
                onChange={(e) => {
                  const found = STUDIO_LANGUAGES.find((l) => l.label === e.target.value);
                  if (found) setSelectedLang(found);
                }}
                className="bg-transparent outline-none"
              >
                {STUDIO_LANGUAGES.map((l) => (
                  <option key={l.label} value={l.label}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>

            <span className="hidden items-center gap-1 rounded-full bg-[#E7F5EE] px-2.5 py-0.5 text-[10px] font-bold text-[#1F6A47] lg:inline-flex">
              <Sparkles className="h-2.5 w-2.5" /> 11/11 Sarvam AI
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setSpeakBack((v) => !v)}
              title={speakBack ? "Voice reply on" : "Voice reply muted"}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E3CFC4] bg-white text-[#57423C] transition hover:bg-[#FFF1ED]"
            >
              {speakBack ? (
                <Volume2 className="h-3.5 w-3.5 text-[#0E7C90]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setHistoryDrawerOpen(true);
                void refreshHistory();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E3CFC4] bg-white px-3 py-1.5 text-[#241916] transition hover:bg-[#FFF1ED]"
            >
              <History className="h-3.5 w-3.5 text-[#0E7C90]" />
              <span className="hidden sm:inline">History</span>
              {savedHistory.length > 0 && (
                <span className="rounded-full bg-[#E6F4FA] px-1.5 py-0.2 text-[10px] text-[#0E7C90] tabular-nums">
                  {savedHistory.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTasksDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E3CFC4] bg-white px-3 py-1.5 text-[#241916] transition hover:bg-[#FFF1ED]"
            >
              <ListChecks className="h-3.5 w-3.5 text-[#D94E2A]" />
              <span className="hidden sm:inline">Tasks</span>
              <span className="rounded-full bg-[#FFF1ED] px-1.5 py-0.2 text-[10px] text-[#973311] tabular-nums">
                {tasks.length}
              </span>
            </button>
            <Link
              href={shopHref}
              className="hidden items-center gap-1 rounded-full border border-[#E8D5CD] bg-[#FFF4EF] px-3 py-1.5 text-[#973311] transition hover:bg-[#FFE9E0] md:inline-flex"
            >
              Shop <ArrowUpRight className="h-3 w-3" />
            </Link>
            <Link
              href="/overview"
              className="hidden items-center gap-1 rounded-full border border-[#E3CFC4] bg-white px-3 py-1.5 text-[#241916] transition hover:bg-[#FFF1ED] sm:inline-flex"
            >
              Workspace <ArrowUpRight className="h-3 w-3" />
            </Link>
            {activeWorkspace?.is_demo && (
              <button
                type="button"
                onClick={() => setShowLoginModal(true)}
                className="rounded-full bg-[#141110] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#2F2623]"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Spatial Voice Stage */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-6 px-4 py-8 text-center sm:px-6">
        {error && (
          <div className="flex w-full max-w-xl items-center justify-between gap-2 rounded-2xl border border-[#BA1A1A]/30 bg-[#FFDAD6]/85 px-4 py-2.5 text-xs font-semibold text-[#93000A] shadow-xs">
            <span>{error}</span>
            <button type="button" onClick={clearError} className="shrink-0">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Hero Orb + Headline */}
        <div className="flex flex-col items-center gap-4">
          <VoiceOrb
            state={analyzing ? "thinking" : orbState}
            level={audioLevel}
            heardSpeech={heardSpeech}
            onClick={() => interruptAndListen()}
          />

          <div className="space-y-2">
            <h1
              className="text-3xl font-extrabold tracking-tight text-[#141110] sm:text-5xl"
              style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
            >
              Say it once.{" "}
              <span className="bg-gradient-to-r from-[#C7441B] via-[#D97706] to-[#0E7C90] bg-clip-text text-transparent">
                Watch it happen.
              </span>
            </h1>
            <p className="mx-auto max-w-xl text-xs leading-relaxed text-[#645049] sm:text-sm">
              Zero chat box. Talk hands-free in 11 Indian languages while your transparent{" "}
              <strong>Pop Out</strong> overlay rides over LeetCode, bills, inventory, or your live
              store as it builds.
            </p>
          </div>
        </div>

        {/* Unified Floating Glass Action Dock */}
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-3xl border border-[#E5D4CA] bg-white/80 p-2 shadow-[0_18px_45px_-22px_rgba(20,17,16,0.28)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => (liveActive ? endCall() : void startCall("voice"))}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold shadow-sm transition active:scale-95 ${
              liveActive
                ? "bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                : "bg-gradient-to-r from-[#C7441B] to-[#E26032] text-white hover:brightness-105"
            }`}
          >
            <Mic className="h-4 w-4" />
            {liveActive ? "End Live Call" : "Start Live Voice"}
          </button>

          <button
            type="button"
            onClick={() => void switchMode("camera")}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition active:scale-95 ${
              liveActive && liveMode === "camera"
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-[#CCE4EE] bg-[#F0F9FC] text-[#0E7C90] hover:bg-[#DFF2F9]"
            }`}
          >
            <Video className="h-4 w-4" />
            Camera
          </button>

          <button
            type="button"
            onClick={() => void switchMode("screen")}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition active:scale-95 ${
              liveActive && liveMode === "screen"
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-[#E3CFC4] bg-white text-[#141110] hover:bg-[#FFF3ED]"
            }`}
          >
            <MonitorUp className="h-4 w-4 text-[#0E7C90]" />
            Share Screen
          </button>

          <span className="hidden h-6 w-px bg-[#E6D5CC] sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-transparent px-3.5 py-2.5 text-xs font-bold text-[#3E2F2A] transition hover:border-[#E3CFC4] hover:bg-[#FFF3ED]"
          >
            <ImagePlus className="h-4 w-4 text-[#D94E2A]" />
            Snap / Bill
          </button>

          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-transparent px-3.5 py-2.5 text-xs font-bold text-[#3E2F2A] transition hover:border-[#E3CFC4] hover:bg-[#FFF3ED]"
          >
            <FileUp className="h-4 w-4 text-[#9A5B13]" />
            Upload Doc
          </button>

          {liveActive && (
            <button
              type="button"
              onClick={() => openPopOut()}
              title="Pop out floating window when switching to LeetCode / Zoom / another app"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D4E6EE] bg-[#F2FAFD] px-3.5 py-2.5 text-xs font-bold text-[#0E7C90] transition hover:bg-[#E1F3FF]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Pop Out
            </button>
          )}
        </div>

        {/* Live Response + Full Detail / Code Showcase Card */}
        {lastArtifact && (
          <section className="w-full max-w-3xl overflow-hidden rounded-3xl border border-[#E5D4CA] bg-white/90 text-left shadow-[0_20px_50px_-28px_rgba(20,17,16,0.3)] backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE2DA] bg-[#FFFBF8] px-4 py-2.5 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF0E9] px-2.5 py-0.5 text-[#973311]">
                <Sparkles className="h-3 w-3" /> {lastArtifact.badge}
              </span>
              <div className="flex items-center gap-2 text-[#8B716A]">
                {lastArtifact.sourceUrl && (
                  <a
                    href={lastArtifact.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[#0E7C90] hover:underline"
                  >
                    {lastArtifact.sourceLabel && lastArtifact.sourceLabel !== lastArtifact.badge
                      ? lastArtifact.sourceLabel
                      : "Source"}{" "}
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                )}
                {lastArtifact.latencyMs ? (
                  <span className="font-mono">{lastArtifact.latencyMs} ms</span>
                ) : null}
              </div>
            </div>

            <div className="space-y-2.5 p-4 sm:p-5">
              {lastArtifact.userText && (
                <p className="text-[11px] font-semibold text-[#8B716A]">
                  You: &ldquo;{lastArtifact.userText}&rdquo;
                </p>
              )}
              <p className="text-sm font-semibold leading-relaxed text-[#141110]">
                {lastArtifact.replyText}
              </p>

              {lastArtifact.previewUrl && !lastArtifact.productScan && (
                <div className="overflow-hidden rounded-2xl border border-[#EFE2DA] bg-[#FAF5F0]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={lastArtifact.previewUrl}
                    alt="Captured frame"
                    className="max-h-60 w-full object-contain"
                  />
                </div>
              )}

              {lastArtifact.detailText && (
                <div className="whitespace-pre-wrap rounded-2xl border border-[#F0E1D8] bg-[#FAF5F0] p-3.5 text-xs leading-relaxed text-[#3B2E2B]">
                  {lastArtifact.detailText}
                </div>
              )}

              {lastArtifact.codeBlock && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0F131A]">
                  <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-[10px] font-bold text-emerald-300">
                    <span>Full Code Solution</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-white hover:bg-white/20"
                    >
                      {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedCode ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <pre className="max-h-64 overflow-auto p-3.5 font-mono text-[11px] leading-relaxed text-emerald-100">
                    {lastArtifact.codeBlock}
                  </pre>
                </div>
              )}

              {lastArtifact.storeArtifact && (
                <div className="rounded-2xl border border-[#E7D8CF] bg-white">
                  <StudioStoreArtifact
                    config={lastArtifact.storeArtifact.config}
                    storefrontPath={lastArtifact.storeArtifact.storefrontPath}
                  />
                </div>
              )}

              {lastArtifact.bill && (
                <div className="pt-1">
                  <StudioBillCard
                    mode={lastArtifact.bill.mode}
                    data={lastArtifact.bill.data}
                    onSaved={(invNo, totalInr) => {
                      replayText(`Saved invoice ${invNo} for ₹${totalInr.toFixed(0)}.`, "en-IN");
                      void loadTasks();
                    }}
                  />
                </div>
              )}

              {lastArtifact.productScan && (
                <div className="pt-1">
                  <StudioProductScanCard
                    scan={lastArtifact.productScan}
                    previewUrl={lastArtifact.previewUrl}
                    shopSlug={activeWorkspace?.workspace_slug || "kaveri-retail-demo"}
                    onSaved={(name) => replayText(`Saved ${name} to inventory!`, "en-IN")}
                  />
                </div>
              )}

              {lastArtifact.khataSaved && (
                <Link
                  href="/vyapar"
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  Ledger saved: {lastArtifact.khataSaved.party_name} · ₹
                  {lastArtifact.khataSaved.amount_inr} → Admin Access
                </Link>
              )}

              {lastArtifact.openAction?.target === "external" && (
                <a
                  href={lastArtifact.openAction.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {lastArtifact.openAction.label} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {lastArtifact.actionDraft && (
                <div className="pt-1">
                  <LiveActionButtons draft={lastArtifact.actionDraft} />
                </div>
              )}
            </div>
          </section>
        )}

        {/* 4 Polished Bento Voice-Command Cards */}
        <section className="grid w-full max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_COMMANDS.map((cmd) => {
            const Icon = cmd.icon;
            return (
              <button
                key={cmd.label}
                type="button"
                onClick={() => void runVoicePrompt(cmd.prompt)}
                className="group flex flex-col justify-between rounded-2xl border border-[#E7D8CF] bg-white/85 p-4 text-left shadow-[0_10px_28px_-22px_rgba(20,17,16,0.3)] backdrop-blur-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#D94E2A]/45 hover:bg-white hover:shadow-[0_16px_36px_-22px_rgba(20,17,16,0.32)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${cmd.tint}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="rounded-full bg-black/[0.04] px-2 py-0.5 text-[9px] font-bold text-[#6F5A53]">
                      {cmd.tag}
                    </span>
                  </div>
                  <p
                    className="mt-3 text-sm font-extrabold text-[#141110]"
                    style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
                  >
                    {cmd.label}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#5B4841]">
                    &ldquo;{cmd.prompt}&rdquo;
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between text-[10px] font-semibold text-[#8B716A]">
                  <span className="truncate">{cmd.hint}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#D94E2A] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            );
          })}
        </section>

        {/* Cross-page Continuous Call Strip */}
        <footer className="flex flex-col items-center gap-2.5 pt-2">
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold text-[#57423C]">
            <span className="text-[#8B716A]">Keep talking across:</span>
            <Link
              href="/inventory"
              className="inline-flex items-center gap-1 rounded-full border border-[#E5D4CA] bg-white/80 px-3 py-1 transition hover:border-[#D94E2A]/50 hover:bg-white"
            >
              <Package className="h-3 w-3 text-[#D94E2A]" /> Inventory
            </Link>
            <Link
              href={shopHref}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5D4CA] bg-white/80 px-3 py-1 transition hover:border-[#2D6A4F]/50 hover:bg-white"
            >
              <Store className="h-3 w-3 text-[#2D6A4F]" /> Live Store
            </Link>
            <Link
              href="/vyapar"
              className="inline-flex items-center gap-1 rounded-full border border-[#E5D4CA] bg-white/80 px-3 py-1 transition hover:border-[#0E7C90]/50 hover:bg-white"
            >
              <Receipt className="h-3 w-3 text-[#0E7C90]" /> Admin Access
            </Link>
            <Link
              href="/knowledge"
              className="inline-flex items-center gap-1 rounded-full border border-[#E5D4CA] bg-white/80 px-3 py-1 transition hover:border-[#9A5B13]/50 hover:bg-white"
            >
              <BookOpenText className="h-3 w-3 text-[#9A5B13]" /> Knowledge
            </Link>
          </div>
          <p
            className="text-[10px] text-[#8B716A]"
            style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
          >
            Saaras v4 · Bulbul v4-flash · sarvam-105b · glm5.3-flash · gemma4 Vision · Pop Out PiP
          </p>
        </footer>
      </main>

      {/* Slide-over Conversation History Drawer */}
      {historyDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#141110]/35 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-sm flex-col border-l border-[#DEC0B8] bg-[#FFF8F6] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#DEC0B8] px-4 py-3.5">
              <div>
                <h2
                  className="text-base font-bold text-[#141110]"
                  style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
                >
                  History ({savedHistory.length})
                </h2>
                <p className="text-[11px] text-[#6F5A53]">
                  {activeWorkspace?.is_demo
                    ? "Sign in to sync chats across sessions"
                    : `Private to ${user?.email || "your account"}`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {savedHistory.length > 0 && !activeWorkspace?.is_demo && (
                  <button
                    type="button"
                    onClick={() => void clearHistory()}
                    title="Clear history"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#93000A] hover:bg-[#FFDAD6]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(false)}
                  aria-label="Close history drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#57423C]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 divide-y divide-[#F0DCD6] overflow-y-auto px-4">
              {activeWorkspace?.is_demo ? (
                <div className="space-y-3 py-12 text-center">
                  <p className="text-xs leading-relaxed text-[#6F5A53]">
                    Guest mode doesn&apos;t save chat history permanently. Sign in with Google to
                    keep all your voice, camera &amp; screen chats.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryDrawerOpen(false);
                      setShowLoginModal(true);
                    }}
                    className="rounded-full bg-[#141110] px-4 py-2 text-xs font-bold text-white hover:bg-[#2F2623]"
                  >
                    Sign in with Google
                  </button>
                </div>
              ) : historyLoading && savedHistory.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#8B716A]">Loading your history…</p>
              ) : savedHistory.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#8B716A]">
                  No past conversations yet — start talking and they&apos;ll appear here!
                </p>
              ) : (
                savedHistory.map((h) => (
                  <div key={h.id} className="space-y-1.5 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#8B716A]">
                      <span className="rounded-full bg-[#FFF0E9] px-2 py-0.5 font-bold text-[#973311]">
                        {h.direction === "studio_video"
                          ? "Video / Screen"
                          : h.direction === "studio_text"
                            ? "Text"
                            : "Voice"}
                      </span>
                      <div className="flex items-center gap-2">
                        {h.created_at && <span>{formatRelativeTime(h.created_at)}</span>}
                        {h.reply_text && (
                          <button
                            type="button"
                            onClick={() => replayText(h.reply_text, h.language_code)}
                            title="Play reply"
                            className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0E7C90] hover:bg-[#E6F4FA]"
                          >
                            <Volume2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    {h.transcript && (
                      <p className="font-bold text-[#241916]">You: &ldquo;{h.transcript}&rdquo;</p>
                    )}
                    {h.reply_text && (
                      <p className="leading-relaxed text-[#57423C]">{h.reply_text}</p>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="flex items-center justify-between border-t border-[#DEC0B8] bg-white px-4 py-3 text-xs font-bold">
              <Link href="/ask" className="text-[#973311] hover:underline">
                Open full Chat view →
              </Link>
              <button
                type="button"
                onClick={() => setHistoryDrawerOpen(false)}
                className="text-[#6F5A53] hover:text-[#141110]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Tasks Drawer */}
      {tasksDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#141110]/35 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-sm flex-col border-l border-[#DEC0B8] bg-[#FFF8F6] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#DEC0B8] px-4 py-3.5">
              <div>
                <h2
                  className="text-base font-bold text-[#141110]"
                  style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
                >
                  Saved Actions ({tasks.length})
                </h2>
                <p className="text-[11px] text-[#6F5A53]">
                  Workspace: {activeWorkspace?.workspace_name || "Demo"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTasksDrawerOpen(false)}
                aria-label="Close tasks drawer"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#57423C]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 divide-y divide-[#F0DCD6] overflow-y-auto px-4">
              {tasks.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#8B716A]">
                  No actions saved yet — speak one anytime!
                </p>
              ) : (
                tasks.map((t) => (
                  <div key={t.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p
                        className={`font-bold ${
                          t.status === "done" ? "line-through text-[#8B716A]" : "text-[#241916]"
                        }`}
                      >
                        {t.title}
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#8B716A]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {t.due_label}
                        </span>
                        <span>· {t.task_type.replace("_", " ")}</span>
                        <span>· {formatRelativeTime(t.created_at)}</span>
                      </p>
                    </div>
                    {t.status !== "done" && t.status !== "awaiting_approval" && (
                      <button
                        type="button"
                        onClick={() => void markDone(t.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DDF3E4] px-2.5 py-1 text-[10px] font-bold text-[#0F472A]"
                      >
                        <Check className="h-3 w-3" /> Done
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="flex items-center justify-between border-t border-[#DEC0B8] bg-white px-4 py-3 text-xs font-bold">
              <div className="flex items-center gap-3">
                <Link href="/approvals" className="text-[#973311] hover:underline">
                  Approvals →
                </Link>
                <Link href="/knowledge" className="text-[#0E7C90] hover:underline">
                  Knowledge →
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setTasksDrawerOpen(false)}
                className="text-[#6F5A53] hover:text-[#141110]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <StudioLoginModal
        open={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onAuthenticated={() => {
          void loadTasks();
        }}
        draftTitle={lastArtifact?.actionDraft?.title || ""}
        draftDue={lastArtifact?.actionDraft?.due_label || "Today"}
        draftPriority={lastArtifact?.actionDraft?.priority || "medium"}
        draftContact={lastArtifact?.actionDraft?.contact_hint || ""}
        isDemoUser={Boolean(activeWorkspace?.is_demo)}
      />
    </div>
  );
}
