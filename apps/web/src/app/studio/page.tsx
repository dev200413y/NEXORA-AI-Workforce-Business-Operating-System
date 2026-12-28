"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Camera,
  Check,
  Clock,
  FileUp,
  ImagePlus,
  ListChecks,
  Mic,
  MonitorUp,
  Package,
  Store,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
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
    label: "Build Live Storefront",
    prompt: "Meri organic kirana store ki website bana do — sage green theme, 30 min delivery",
    hint: "Auto-opens /store while voice call stays alive",
  },
  {
    label: "Show Inventory Live",
    prompt: "Inventory dikhao",
    hint: "Opens Inventory under the transparent overlay",
  },
  {
    label: "Create Bill by Voice",
    prompt: "Ramesh ko 5 biscuit 10 rupaye aur 2 tel 140 rupaye ka bill bana do",
    hint: "Opens editable GST bill right in the overlay",
  },
  {
    label: "Live Weather Check",
    prompt: "Delhi mein abhi weather kitna hai?",
    hint: "Real-time web lookup spoken back aloud",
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
    clearError,
  } = useLiveAssistant();

  const [tasks, setTasks] = useState<ActionTask[]>([]);
  const [tasksDrawerOpen, setTasksDrawerOpen] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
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

  useEffect(() => {
    if (!loading && !user && !autoDemoAttemptedRef.current) {
      autoDemoAttemptedRef.current = true;
      void demoLogin("retail")
        .then(() => void loadTasks())
        .catch(() => {});
      return;
    }
    if (user) void loadTasks();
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

  const shopHref = `/store/${activeWorkspace?.workspace_slug || "kaveri-retail-demo"}`;

  return (
    <div
      className="flex min-h-[100dvh] flex-col bg-[#FBF7F4] text-[#1D1614]"
      style={{ fontFamily: "var(--font-pt-sans), var(--font-devanagari), sans-serif" }}
    >
      {/* Hidden File Pickers (Zero text chat input!) */}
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

      {/* Minimal Header */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-[#E9DCD5] bg-[#FBF7F4]/92 px-3 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href="/" className="flex items-center gap-2">
            <span className="h-8 w-8 overflow-hidden rounded-xl border border-[#E9DCD5] bg-[#FBF7F4] shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/nexora-hero-bot.jpg"
                alt="NEXORA"
                className="h-full w-full object-cover"
              />
            </span>
            <span
              className="text-lg font-extrabold tracking-tight text-[#141110]"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              NEXORA
            </span>
          </Link>
          <select
            aria-label="Language"
            value={selectedLang.label}
            onChange={(e) => {
              const found = STUDIO_LANGUAGES.find((l) => l.label === e.target.value);
              if (found) setSelectedLang(found);
            }}
            className="rounded-full border border-[#DEC0B8] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#57423C] outline-none"
          >
            {STUDIO_LANGUAGES.map((l) => (
              <option key={l.label} value={l.label}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setSpeakBack((v) => !v)}
            title={speakBack ? "Voice reply on" : "Voice reply muted"}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DEC0B8] bg-white text-[#57423C] hover:bg-[#FFF1ED]"
          >
            {speakBack ? (
              <Volume2 className="h-3.5 w-3.5 text-[#0E7C90]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTasksDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DEC0B8] bg-white px-3 py-1.5 text-[11px] text-[#241916] hover:bg-[#FFF1ED]"
          >
            <ListChecks className="h-3.5 w-3.5 text-[#D94E2A]" />
            Tasks ({tasks.length})
          </button>
          <Link
            href="/vyapar"
            className="hidden items-center gap-1 rounded-full border border-[#DEC0B8] bg-white px-3 py-1.5 text-[11px] text-[#0E7C90] hover:bg-[#E1F3FF] sm:inline-flex"
          >
            Admin Access <ArrowUpRight className="h-3 w-3" />
          </Link>
          {activeWorkspace?.is_demo && (
            <button
              type="button"
              onClick={() => setShowLoginModal(true)}
              className="hidden rounded-full border border-[#D94E2A]/30 bg-[#FFF1ED] px-2.5 py-1 text-[10px] font-bold text-[#973311] hover:bg-[#FFE4DD] md:inline-flex"
            >
              Sign in
            </button>
          )}
          <Link
            href={shopHref}
            className="hidden items-center gap-1 rounded-full border border-[#DEC0B8] bg-[#FFF1ED] px-3 py-1.5 text-[11px] text-[#973311] sm:inline-flex"
          >
            Shop <ArrowUpRight className="h-3 w-3" />
          </Link>
          <Link
            href="/overview"
            className="hidden items-center gap-1 rounded-full border border-[#DEC0B8] bg-white px-3 py-1.5 text-[11px] text-[#241916] hover:bg-[#FFF1ED] md:inline-flex"
          >
            Workspace <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </header>

      {/* Pure Voice, Camera & Screen-Share Stage (No Text Chat Box!) */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-4 py-8 text-center sm:px-6">
        {error && (
          <div className="flex w-full max-w-lg items-center justify-between gap-2 rounded-2xl border border-[#BA1A1A]/30 bg-[#FFDAD6]/80 px-4 py-2 text-xs font-medium text-[#93000A]">
            <span>{error}</span>
            <button type="button" onClick={clearError} className="shrink-0">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <VoiceOrb
          state={analyzing ? "thinking" : orbState}
          level={audioLevel}
          heardSpeech={heardSpeech}
          onClick={() => interruptAndListen()}
        />

        <div className="space-y-1.5">
          <h1
            className="text-2xl font-extrabold tracking-tight text-[#141110] sm:text-4xl"
            style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
          >
            NEXORA — How can we help you?
          </h1>
          <p className="mx-auto max-w-lg text-xs text-[#6F5A53] sm:text-sm">
            Zero typing. Keep talking while your floating transparent overlay rides over your
            inventory, bills, packets, or live website as it builds.
          </p>
        </div>

        {/* Primary Floating Overlay Triggers */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => (liveActive ? endCall() : void startCall("voice"))}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold shadow-sm transition active:scale-95 ${
              liveActive
                ? "bg-[#DC2626] text-white"
                : "bg-[#D94E2A] text-white hover:bg-[#C2411F]"
            }`}
          >
            <Mic className="h-4 w-4" />
            {liveActive ? "End Live Call" : "Start Live Voice"}
          </button>

          <button
            type="button"
            onClick={() => void switchMode("camera")}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-extrabold transition active:scale-95 ${
              liveActive && liveMode === "camera"
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-[#0E7C90]/30 bg-[#E1F3FF] text-[#0E7C90] hover:bg-[#CBEBFF]"
            }`}
          >
            <Video className="h-4 w-4" />
            Floating Camera
          </button>

          <button
            type="button"
            onClick={() => void switchMode("screen")}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-extrabold transition active:scale-95 ${
              liveActive && liveMode === "screen"
                ? "border-sky-600 bg-sky-600 text-white"
                : "border-[#241916]/15 bg-white text-[#141110] hover:bg-[#FFF1ED]"
            }`}
          >
            <MonitorUp className="h-4 w-4 text-[#0E7C90]" />
            Share Screen
          </button>

          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DEC0B8] bg-white px-4 py-2.5 text-xs font-bold text-[#241916] hover:bg-[#FFF1ED]"
          >
            <ImagePlus className="h-4 w-4 text-[#D94E2A]" />
            Snap / Bill
          </button>

          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DEC0B8] bg-white px-4 py-2.5 text-xs font-bold text-[#241916] hover:bg-[#FFF1ED]"
          >
            <FileUp className="h-4 w-4 text-[#9A5B13]" />
            Upload Doc
          </button>
        </div>

        {/* Live Spoken Caption Summary (when not empty) */}
        {lastArtifact && (
          <div className="w-full max-w-xl rounded-2xl border border-[#DEC0B8] bg-white/90 px-4 py-3 text-left shadow-xs">
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
              <span className="rounded-full bg-[#FFF1ED] px-2 py-0.5 text-[#973311]">
                {lastArtifact.badge}
              </span>
              {lastArtifact.latencyMs ? (
                <span className="font-mono text-[#8B716A]">{lastArtifact.latencyMs} ms</span>
              ) : null}
            </div>
            <p className="mt-1.5 text-xs font-medium text-[#1D1614]">{lastArtifact.replyText}</p>
            {lastArtifact.detailText && (
              <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-[#FFF8F6] p-2.5 text-[11px] leading-relaxed text-[#3B2E2B]">
                {lastArtifact.detailText}
              </p>
            )}
            {lastArtifact.codeBlock && (
              <pre className="mt-2 max-h-56 overflow-auto rounded-xl bg-[#11141B] p-3 font-mono text-[11px] leading-relaxed text-emerald-200">
                {lastArtifact.codeBlock}
              </pre>
            )}
          </div>
        )}

        {/* Tap-to-Try Voice Commands (Instant Execution, No Text Input) */}
        <div className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
          {QUICK_COMMANDS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => void runVoicePrompt(s.prompt)}
              className="rounded-2xl border border-[#DEC0B8] bg-white px-4 py-3 text-left transition hover:border-[#D94E2A]/60 hover:bg-[#FFFBF9]"
            >
              <p className="text-[11px] font-extrabold text-[#D94E2A]">{s.label}</p>
              <p className="mt-0.5 text-xs font-semibold text-[#241916]">&ldquo;{s.prompt}&rdquo;</p>
              <p className="mt-1 text-[10px] text-[#7A635B]">{s.hint}</p>
            </button>
          ))}
        </div>

        {/* Navigate Anywhere — Call Stays Running on Top! */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-[11px] font-bold text-[#57423C]">
          <span className="text-[#8B716A]">Keep talking across:</span>
          <Link
            href="/inventory"
            className="inline-flex items-center gap-1 rounded-full border border-[#DEC0B8] bg-white px-3 py-1 hover:border-[#D94E2A]/60"
          >
            <Package className="h-3 w-3 text-[#D94E2A]" /> Inventory
          </Link>
          <Link
            href={shopHref}
            className="inline-flex items-center gap-1 rounded-full border border-[#DEC0B8] bg-white px-3 py-1 hover:border-[#D94E2A]/60"
          >
            <Store className="h-3 w-3 text-[#2D6A4F]" /> Live Store
          </Link>
          <Link
            href="/vyapar"
            className="inline-flex items-center gap-1 rounded-full border border-[#DEC0B8] bg-white px-3 py-1 hover:border-[#D94E2A]/60"
          >
            <Camera className="h-3 w-3 text-[#0E7C90]" /> Admin Access
          </Link>
        </div>

        <p
          className="text-[10px] text-[#8B716A]"
          style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
        >
          Saaras v4 · Bulbul v4-flash · sarvam-105b · glm5.3-flash · gemma4 Vision · Screen Share
        </p>
      </main>

      {/* Slide-over Tasks Drawer */}
      {tasksDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#141110]/30 backdrop-blur-[1px]">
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
              <Link href="/approvals" className="text-[#973311] hover:underline">
                Approvals →
              </Link>
              <Link href="/knowledge" className="text-[#0E7C90] hover:underline">
                Knowledge →
              </Link>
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
