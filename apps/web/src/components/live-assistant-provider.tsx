"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Send,
  SwitchCamera,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { LiveActionButtons } from "@/components/live-action-buttons";
import { StudioBillCard, type StudioBillData } from "@/components/studio-bill-card";
import {
  StudioProductScanCard,
  type ScannedProductDraft,
} from "@/components/studio-product-scan-card";
import { StudioStoreArtifact } from "@/components/studio-store-artifact";
import type { OrbState } from "@/components/voice-orb";
import { apiRequest, ApiError, getStoredToken } from "@/lib/api";
import {
  createCalendarReminder,
  getGoogleAccessToken,
  sendGmailMessage,
} from "@/lib/google-workspace";
import type {
  StoreConfigData,
  StudioExtractResponse,
  StudioImageAnalyzeOut,
} from "@/lib/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

export const STUDIO_LANGUAGES = [
  { code: "unknown", label: "Auto" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "en-IN", label: "English" },
  { code: "en-IN", label: "Hinglish" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "te-IN", label: "తెలుగు" },
  { code: "mr-IN", label: "मराठी" },
  { code: "bn-IN", label: "বাংলা" },
  { code: "gu-IN", label: "ગુજરાતી" },
  { code: "kn-IN", label: "ಕನ್ನಡ" },
  { code: "ml-IN", label: "മലയാളം" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ" },
];

export type LiveMode = "voice" | "camera" | "screen";
type OverlaySize = "pill" | "pip" | "wide";

export interface LiveArtifact {
  id: string;
  badge: string;
  userText: string;
  replyText: string;
  detailText?: string | null;
  codeBlock?: string | null;
  latencyMs?: number;
  model?: string;
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  previewUrl?: string;
  needsPhoto?: boolean;
  photoPurpose?: "bill" | "product" | "general" | null;
  bill?: { mode: "scanned" | "draft"; data: StudioBillData };
  productScan?: ScannedProductDraft;
  storeArtifact?: { config: StoreConfigData; storefrontPath: string };
  khataSaved?: { party_name: string; entry_type: string; amount_inr: number };
  openAction?: {
    app_name: string;
    label: string;
    url: string;
    target: "external" | "internal";
    prefilled_text?: string | null;
    note?: string | null;
  };
  actionDraft?: {
    title: string;
    task_type: "task" | "follow_up" | "reminder" | "gmail_draft";
    due_label: string;
    priority: "low" | "medium" | "high";
    contact_hint: string;
    email_to: string;
    email_subject: string;
    email_body: string;
    raw_prompt: string;
    language_code: string;
    provider_mode: string;
    model_id: string;
    latency_ms: number;
    saved?: boolean;
  };
}

export interface StudioHistoryItem {
  id: string;
  direction: string;
  language_code: string;
  transcript: string;
  reply_text: string;
  model_id: string;
  created_at: string | null;
}

interface LiveAssistantContextValue {
  liveActive: boolean;
  liveMode: LiveMode;
  orbState: OrbState;
  muted: boolean;
  speakBack: boolean;
  audioLevel: number;
  heardSpeech: boolean;
  selectedLang: { code: string; label: string };
  lastArtifact: LiveArtifact | null;
  savedHistory: StudioHistoryItem[];
  historyLoading: boolean;
  error: string | null;
  analyzing: boolean;
  guestTurnsUsed: number;
  freeGuestLimit: number;
  setSelectedLang: (lang: { code: string; label: string }) => void;
  setSpeakBack: React.Dispatch<React.SetStateAction<boolean>>;
  startCall: (mode?: LiveMode) => Promise<void>;
  switchMode: (mode: LiveMode) => Promise<void>;
  endCall: () => void;
  toggleMute: () => void;
  interruptAndListen: () => void;
  runVoicePrompt: (prompt: string) => Promise<void>;
  analyzeImageFile: (file: File, question?: string) => Promise<void>;
  uploadKnowledgeDoc: (file: File) => Promise<void>;
  refreshHistory: () => Promise<void>;
  clearHistory: () => Promise<void>;
  replayText: (text: string, langCode?: string) => void;
  clearError: () => void;
  showOverlay: () => void;
  openPopOut: () => void;
}

const LiveAssistantContext = createContext<LiveAssistantContextValue | null>(null);

export function useLiveAssistant() {
  const ctx = useContext(LiveAssistantContext);
  if (!ctx) throw new Error("useLiveAssistant must be used inside LiveAssistantProvider");
  return ctx;
}

const FREE_GUEST_TURNS = 10;

export function LiveAssistantProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, activeWorkspace, demoLogin } = useAuth();

  const [selectedLang, setSelectedLangState] = useState(STUDIO_LANGUAGES[0]);
  const [liveActive, setLiveActive] = useState(false);
  const [liveMode, setLiveMode] = useState<LiveMode>("voice");
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [overlaySize, setOverlaySize] = useState<OverlaySize>("pip");
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [muted, setMuted] = useState(false);
  const [speakBack, setSpeakBack] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);
  const [heardSpeech, setHeardSpeech] = useState(false);
  const [lastArtifact, setLastArtifact] = useState<LiveArtifact | null>(null);
  const [savedHistory, setSavedHistory] = useState<StudioHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
  const [guestTurnsUsed] = useState(0);

  // Drag offset for floating glass PiP window
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  // Media / Audio refs (NEVER torn down on route changes!)
  const audioOutRef = useRef<HTMLAudioElement | null>(null);
  const captureVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const visualStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const bargeRafRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const speechStartedRef = useRef(false);

  // Mutable state mirrors so loops never see stale closures
  const liveActiveRef = useRef(false);
  liveActiveRef.current = liveActive;
  const liveModeRef = useRef<LiveMode>("voice");
  liveModeRef.current = liveMode;
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const speakBackRef = useRef(true);
  speakBackRef.current = speakBack;
  const selectedLangRef = useRef(selectedLang);
  selectedLangRef.current = selectedLang;
  const historyRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const activeDraftRef = useRef<LiveArtifact["actionDraft"] | null>(null);
  const activeBillRef = useRef<StudioBillData | null>(null);
  const pendingPhotoQRef = useRef("");
  const startListeningRef = useRef<() => Promise<void>>(async () => {});
  const openPipRef = useRef<(silent?: boolean) => Promise<void>>(async () => {});
  const pipWinRef = useRef<Window | null>(null);
  const [pipOpen, setPipOpen] = useState(false);

  // Client-side guest cap removed; clear any stale saved counter.
  useEffect(() => {
    try {
      window.localStorage.removeItem("nexora_guest_turns");
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Re-attach live MediaStream whenever overlay expands/resizes, mode changes, or PiP toggles
  useEffect(() => {
    const stream = visualStreamRef.current;
    if (!stream || (liveMode !== "camera" && liveMode !== "screen")) return;
    for (const el of [captureVideoRef.current, previewVideoRef.current]) {
      if (!el) continue;
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      void el.play().catch(() => {});
    }
  }, [liveMode, overlaySize, overlayVisible, pipOpen]);

  const setSelectedLang = useCallback((lang: { code: string; label: string }) => {
    setSelectedLangState(lang);
    selectedLangRef.current = lang;
  }, []);

  const unlockAudio = () => {
    const el = audioOutRef.current;
    if (!el) return;
    el.volume = 1.0;
    el.muted = false;
    el.src =
      "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
    void el.play().catch(() => {});
  };

  const stopAudioLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (bargeRafRef.current) cancelAnimationFrame(bargeRafRef.current);
    bargeRafRef.current = null;
    if (recorderRef.current && recorderRef.current.state === "recording") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore already stopped recorder
      }
    }
    recorderRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    setAudioLevel(0);
    setHeardSpeech(false);
    speechStartedRef.current = false;
  }, []);

  const stopVisualStream = useCallback(() => {
    if (visualStreamRef.current) {
      visualStreamRef.current.getTracks().forEach((t) => t.stop());
      visualStreamRef.current = null;
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
    if (captureVideoRef.current) {
      captureVideoRef.current.srcObject = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    const el = audioOutRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
  }, []);

  const captureVisualFrame = useCallback(async (): Promise<Blob | null> => {
    const cap = captureVideoRef.current;
    const prev = previewVideoRef.current;
    const v =
      cap && cap.videoWidth > 0 && cap.videoHeight > 0
        ? cap
        : prev && prev.videoWidth > 0 && prev.videoHeight > 0
          ? prev
          : null;
    if (!v || !visualStreamRef.current) return null;
    const maxW = liveModeRef.current === "screen" ? 1024 : 768;
    const scale = Math.min(1, maxW / v.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
  }, []);

  const ensureAuth = useCallback(async (): Promise<boolean> => {
    if (user || getStoredToken()) return true;
    try {
      await demoLogin("retail");
      return true;
    } catch {
      setError("Connecting to NEXORA backend — please retry in a moment.");
      return false;
    }
  }, [demoLogin, user]);

  const checkGuestLimit = useCallback((): boolean => {
    // Guest explore cap disabled so testing & hackathon demos never hit a local wall.
    // Backend per-IP sliding-window rate limits still protect the live API.
    return true;
  }, []);

  const refreshHistory = useCallback(async () => {
    if (!user || !activeWorkspace || activeWorkspace.is_demo) {
      setSavedHistory([]);
      return;
    }
    setHistoryLoading(true);
    try {
      const res = await apiRequest<{ items: StudioHistoryItem[] }>(
        "/api/v1/studio/history?limit=40"
      );
      const items = Array.isArray(res.items) ? res.items : [];
      setSavedHistory(items);
      // Seed conversational memory from the latest persisted turns (oldest -> newest)
      if (historyRef.current.length === 0 && items.length > 0) {
        const recent = [...items].slice(0, 4).reverse();
        const seeded: Array<{ role: "user" | "assistant"; content: string }> = [];
        for (const it of recent) {
          if (it.transcript) seeded.push({ role: "user", content: it.transcript });
          if (it.reply_text) seeded.push({ role: "assistant", content: it.reply_text });
        }
        historyRef.current = seeded.slice(-6);
      }
    } catch {
      // Backend might be restarting or on older image without /history yet
    } finally {
      setHistoryLoading(false);
    }
  }, [activeWorkspace, user]);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  const clearHistory = useCallback(async () => {
    if (user && activeWorkspace && !activeWorkspace.is_demo) {
      try {
        await apiRequest("/api/v1/studio/history", { method: "DELETE" });
      } catch {
        // Ignore network errors while clearing local view
      }
    }
    setSavedHistory([]);
    historyRef.current = [];
  }, [activeWorkspace, user]);

  const recordTurn = useCallback(
    (art: LiveArtifact) => {
      historyRef.current = [
        ...historyRef.current.slice(-6),
        { role: "user", content: art.userText },
        { role: "assistant", content: art.replyText },
      ];
      setLastArtifact(art);
      setOverlayVisible(true);
      if (user && activeWorkspace && !activeWorkspace.is_demo) {
        setSavedHistory((prev) => [
          {
            id: art.id,
            direction:
              liveModeRef.current === "screen" || liveModeRef.current === "camera"
                ? "studio_video"
                : "studio_voice",
            language_code: selectedLangRef.current.code,
            transcript: art.userText || "",
            reply_text: art.replyText || "",
            model_id: art.model || "sarvam",
            created_at: new Date().toISOString(),
          },
          ...prev.filter((p) => p.id !== art.id),
        ].slice(0, 60));
      }
      if (art.actionDraft) activeDraftRef.current = art.actionDraft;
      if (art.bill?.mode === "draft") activeBillRef.current = art.bill.data;
    },
    [activeWorkspace, user]
  );

  const startBargeInWatch = useCallback(async () => {
    if (mutedRef.current || !liveActiveRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
      const el = audioOutRef.current;
      if (!liveActiveRef.current || !el || el.paused) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      audioStreamRef.current = stream;
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      audioCtxRef.current = ctx;
      const td = new Uint8Array(analyser.fftSize);
      const startAt = Date.now();
      const echo: number[] = [];
      let threshold = 0.45;
      let loudAt: number | null = null;

      const tick = () => {
        const cur = audioOutRef.current;
        if (!liveActiveRef.current || !cur || cur.paused) return;
        analyser.getByteTimeDomainData(td);
        let sq = 0;
        for (let i = 0; i < td.length; i++) {
          const val = (td[i] - 128) / 128;
          sq += val * val;
        }
        const rms = Math.min(1, Math.sqrt(sq / td.length) * 7.5);
        setAudioLevel(rms);
        if (Date.now() - startAt < 550) {
          echo.push(rms);
          const avg = echo.reduce((a, b) => a + b, 0) / Math.max(1, echo.length);
          threshold = Math.min(0.76, Math.max(0.42, avg * 1.9 + 0.16));
        } else if (rms > threshold) {
          if (loudAt === null) loudAt = Date.now();
          else if (Date.now() - loudAt >= 240) {
            stopPlayback();
            stopAudioLoop();
            void startListeningRef.current();
            return;
          }
        } else {
          loudAt = null;
        }
        bargeRafRef.current = requestAnimationFrame(tick);
      };
      bargeRafRef.current = requestAnimationFrame(tick);
    } catch {
      // Tap fallback works fine
    }
  }, [stopAudioLoop, stopPlayback]);

  const speakReply = useCallback(
    (text: string, langCode: string) => {
      const el = audioOutRef.current;
      if (!speakBackRef.current || !el || !text.trim()) {
        if (liveActiveRef.current && !mutedRef.current) {
          window.setTimeout(() => void startListeningRef.current(), 220);
        } else {
          setOrbState("idle");
        }
        return;
      }
      const supported = [
        "bn-IN",
        "en-IN",
        "gu-IN",
        "hi-IN",
        "kn-IN",
        "ml-IN",
        "mr-IN",
        "pa-IN",
        "ta-IN",
        "te-IN",
      ];
      const hasDev = /[\u0900-\u097F]/.test(text);
      const ttsLang = hasDev ? "hi-IN" : supported.includes(langCode) ? langCode : "en-IN";
      const params = new URLSearchParams({
        text,
        language_code: ttsLang,
        speaker: "simran_enhi_customer",
      });
      setOrbState("speaking");
      el.volume = 1.0;
      el.muted = false;
      el.src = `${API_BASE}/api/v1/voice/stream-tts?${params.toString()}`;
      el.onended = () => {
        stopAudioLoop();
        if (liveActiveRef.current && !mutedRef.current) {
          window.setTimeout(() => void startListeningRef.current(), 220);
        } else {
          setOrbState("idle");
        }
      };
      el.onerror = () => {
        stopAudioLoop();
        if (liveActiveRef.current && !mutedRef.current) void startListeningRef.current();
        else setOrbState("idle");
      };
      void el
        .play()
        .then(() => {
          window.setTimeout(() => {
            if (liveActiveRef.current && el && !el.paused) void startBargeInWatch();
          }, 250);
        })
        .catch(() => {
          setError("Tap speaker or screen once to unmute live voice.");
          if (liveActiveRef.current && !mutedRef.current) void startListeningRef.current();
          else setOrbState("idle");
        });
    },
    [startBargeInWatch, stopAudioLoop]
  );

  const attachVisualMode = useCallback(
    async (mode: LiveMode, nextFacing?: "environment" | "user"): Promise<boolean> => {
      if (mode === "voice") {
        stopVisualStream();
        setLiveMode("voice");
        liveModeRef.current = "voice";
        return true;
      }
      if (mode === "screen") {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
          setError("Screen share isn't supported in this browser — use Camera instead.");
          return false;
        }
        try {
          stopVisualStream();
          const sStream = await navigator.mediaDevices.getDisplayMedia({
            video: {
              displaySurface: "monitor",
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
            preferCurrentTab: false,
            surfaceSwitching: "include",
          } as DisplayMediaStreamOptions);
          // Warn gently if user picked Current Tab instead of Entire Screen / Window
          const track = sStream.getVideoTracks()[0];
          const surface = track?.getSettings?.().displaySurface;
          if (surface === "browser") {
            setError("Tip: Pick 'Entire Screen' or LeetCode Window so switching tabs works live.");
          }
          if (track) {
            track.onended = () => {
              if (liveModeRef.current === "screen") {
                stopVisualStream();
                setLiveMode("voice");
                liveModeRef.current = "voice";
              }
            };
          }
          visualStreamRef.current = sStream;
          setLiveMode("screen");
          liveModeRef.current = "screen";
          for (const el of [captureVideoRef.current, previewVideoRef.current]) {
            if (!el) continue;
            el.srcObject = sStream;
            await el.play().catch(() => {});
          }
          return true;
        } catch {
          setError("Screen share cancelled or blocked by browser.");
          return false;
        }
      }
      // mode === "camera"
      try {
        stopVisualStream();
        const useFacing = nextFacing || facingMode;
        const cStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: useFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        visualStreamRef.current = cStream;
        setLiveMode("camera");
        liveModeRef.current = "camera";
        for (const el of [captureVideoRef.current, previewVideoRef.current]) {
          if (!el) continue;
          el.srcObject = cStream;
          await el.play().catch(() => {});
        }
        return true;
      } catch {
        setError("Camera permission denied or unavailable.");
        return false;
      }
    },
    [facingMode, stopVisualStream]
  );

  const handleExtractPayload = useCallback(
    (data: StudioExtractResponse) => {
      const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const draft =
        data.is_action !== false && data.title.trim()
          ? {
              title: data.title,
              task_type: data.task_type,
              due_label: data.due_label,
              priority: data.priority,
              contact_hint: data.contact_hint || "",
              email_to: data.email_to || "",
              email_subject: data.email_subject || "",
              email_body: data.email_body || "",
              raw_prompt: data.transcript,
              language_code: data.detected_language,
              provider_mode: data.provider_mode,
              model_id: data.model_id,
              latency_ms: data.latency_ms,
            }
          : undefined;

      const badge = data.needs_photo
        ? data.photo_purpose === "bill"
          ? "Show bill on Camera"
          : "Show photo on Camera"
        : data.intent === "store_builder"
          ? `Live Store · ${data.model_id}`
          : data.intent === "open_video_call"
            ? data.open_action?.url === "#screen-share"
              ? "Screen Share"
              : "Floating Camera"
            : data.intent === "open_app" && data.open_action
              ? data.open_action.app_name
              : data.intent === "khata_entry"
                ? "Khata saved"
                : data.intent === "web_lookup"
                  ? data.source_label || "Live web"
                  : data.intent === "bill_draft"
                    ? "Draft bill"
                    : "NEXORA Live";

      recordTurn({
        id: uid,
        badge,
        userText: data.transcript,
        replyText: data.spoken_confirmation,
        latencyMs: data.latency_ms,
        model: data.model_id,
        sourceLabel: data.source_label,
        sourceUrl: data.source_url,
        needsPhoto: Boolean(data.needs_photo),
        photoPurpose: data.photo_purpose || null,
        bill:
          data.intent === "bill_draft" && data.bill_draft
            ? { mode: "draft", data: data.bill_draft }
            : undefined,
        storeArtifact:
          data.intent === "store_builder" && data.store_config && data.storefront_path
            ? { config: data.store_config, storefrontPath: data.storefront_path }
            : undefined,
        khataSaved:
          data.intent === "khata_entry" && data.khata_entry ? data.khata_entry : undefined,
        openAction:
          data.intent === "open_app" && data.open_action ? data.open_action : undefined,
        actionDraft: draft,
      });

      // Live Watch! When store is built, navigate right to /store/[slug] while keeping the call alive!
      if (data.intent === "store_builder" && data.storefront_path) {
        router.push(data.storefront_path);
        window.setTimeout(() => window.dispatchEvent(new Event("nexora:store-updated")), 350);
      }

      // Hands-free internal navigation without stopping the voice call!
      if (data.intent === "open_app" && data.open_action) {
        if (data.open_action.target === "internal") {
          if (!data.open_action.url.startsWith("#")) {
            router.push(data.open_action.url);
            if (data.open_action.url === "/inventory") {
              window.setTimeout(
                () => window.dispatchEvent(new Event("nexora:inventory-updated")),
                350
              );
            }
          }
        } else {
          // Immediately open Gmail compose / X / LeetCode / WhatsApp in a new tab (honest: user sends)
          try {
            window.open(data.open_action.url, "_blank", "noopener,noreferrer");
          } catch {
            // Popup blockers fall back cleanly to the clickable button right in the overlay.
          }
        }
      }

      // Live bill builder: expand overlay so the user watches the bill build line-by-line!
      if (data.intent === "bill_draft" && overlaySize === "pill") {
        setOverlaySize("pip");
      }

      // Seamless voice trigger for floating Camera or Screen Share (never kills voice call!)
      if (data.intent === "open_video_call") {
        const wantsScreen = data.open_action?.url === "#screen-share";
        void attachVisualMode(wantsScreen ? "screen" : "camera");
      } else if (data.needs_photo) {
        pendingPhotoQRef.current = data.transcript;
        if (liveModeRef.current !== "camera") {
          void attachVisualMode("camera");
        }
      }

      // Hands-free Voice -> Auto-create Google Calendar event (+ self-email copy if asked!)
      // Skip pure "call me" requests so they don't pollute Google Calendar.
      const isPureCallDraft = /phone call|call reminder|call to /i.test(draft?.title || "");
      const wantsSelfMailToo = /mail me|my email|meri email|email me|mujhe mail|mujhe email/i.test(
        data.transcript
      );
      const wantsCalendar =
        draft &&
        draft.task_type !== "gmail_draft" &&
        !isPureCallDraft &&
        /calendar|meeting|appointment|schedule|remind|reminder|कैलेंडर|मीटिंग|रिमाइंडर|याद/i.test(
          `${data.transcript} ${draft.title}`
        );
      if (wantsCalendar && draft && getGoogleAccessToken()) {
        void createCalendarReminder({
          summary: draft.title,
          dueLabel: draft.due_label || "Today",
          description: `Voice reminder (${draft.priority})`,
        })
          .then(async (calRes) => {
            let extra = "";
            if (wantsSelfMailToo && user?.email && !activeWorkspace?.is_demo) {
              try {
                await sendGmailMessage({
                  toEmail: user.email,
                  subject: `NEXORA Reminder: ${draft.title}`,
                  body: `Scheduled via NEXORA Voice Studio:\n\n${draft.title}\nWhen: ${draft.due_label}\nCalendar: ${calRes.html_link || "https://calendar.google.com"}`,
                });
                extra = ` Email copy bhi ${user.email} par bhej di!`;
              } catch {
                // Keep Calendar success clean if Gmail send fails/scope missing
              }
            }
            const doneMsg = `Done! "${draft.title}" (${draft.due_label}) aapke Google Calendar mein add ho gaya!${extra}`;
            setLastArtifact((prev) =>
              prev && prev.id === uid
                ? {
                    ...prev,
                    badge: extra ? "Calendar + Gmail · Done" : "Google Calendar · Added",
                    sourceLabel: "Open Calendar",
                    sourceUrl: calRes.html_link || "https://calendar.google.com",
                    replyText: doneMsg,
                  }
                : prev
            );
            speakReply(doneMsg, data.detected_language);
          })
          .catch(() => {
            speakReply(data.spoken_confirmation, data.detected_language);
          });
        return;
      }

      // Hands-free Voice -> Auto-send Gmail ONLY to the signed-in user's OWN email address
      // (third-party recipients stay human-gated behind the "Send via Gmail" button!).
      if (
        draft &&
        draft.task_type === "gmail_draft" &&
        wantsSelfMailToo &&
        user?.email &&
        !activeWorkspace?.is_demo &&
        getGoogleAccessToken()
      ) {
        const toAddr = user.email;
        void sendGmailMessage({
          toEmail: toAddr,
          subject: draft.email_subject || draft.title,
          body: draft.email_body || draft.title,
        })
          .then(() => {
            const doneMsg = `Sent! Email "${draft.email_subject || draft.title}" aapki email (${toAddr}) par bhej diya gaya!`;
            setLastArtifact((prev) =>
              prev && prev.id === uid
                ? { ...prev, badge: "Gmail · Sent", replyText: doneMsg }
                : prev
            );
            speakReply(doneMsg, data.detected_language);
          })
          .catch(() => {
            speakReply(data.spoken_confirmation, data.detected_language);
          });
        return;
      }

      speakReply(data.spoken_confirmation, data.detected_language);
    },
    [
      activeWorkspace?.is_demo,
      attachVisualMode,
      overlaySize,
      recordTurn,
      router,
      speakReply,
      user?.email,
    ]
  );

  const sendLiveTurn = useCallback(
    async (audioBlob: Blob | null, ext = "webm") => {
      if (inFlightRef.current) return;
      if (!(await ensureAuth()) || !checkGuestLimit()) {
        if (liveActiveRef.current && !mutedRef.current) void startListeningRef.current();
        else setOrbState("idle");
        return;
      }

      inFlightRef.current = true;
      setOrbState("thinking");
      setError(null);
      try {
        const token = getStoredToken();
        const isVisual = liveModeRef.current === "camera" || liveModeRef.current === "screen";
        const frame = isVisual ? await captureVisualFrame() : null;

        if (frame) {
          const form = new FormData();
          const safeAudio =
            audioBlob && audioBlob.size >= 3200
              ? audioBlob
              : new Blob([new Uint8Array(0)], { type: "audio/webm" });
          form.append("audio", safeAudio, `live.${ext}`);
          form.append("image", frame, `frame-${Date.now()}.jpg`);
          form.append("language_code", selectedLangRef.current.code);
          if (historyRef.current.length > 0) {
            form.append("history", JSON.stringify(historyRef.current));
          }
          const res = await fetch(`${API_BASE}/api/v1/studio/live-video-turn`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            credentials: "include",
            body: form,
          });
          if (!res.ok) {
            const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
            throw new Error(err?.error?.message || `Live vision failed (${res.status})`);
          }
          const data = (await res.json()) as {
            transcript: string;
            detected_language: string;
            kind: "bill" | "product" | "general";
            model: string;
            summary: string;
            detail?: string | null;
            code?: string | null;
            source_label?: string | null;
            source_url?: string | null;
            bill?: StudioBillData | null;
            product?: Omit<ScannedProductDraft, "model" | "latency_ms"> | null;
            latency_ms: number;
          };
          const previewUrl = URL.createObjectURL(frame);
          const prodScan: ScannedProductDraft | undefined =
            data.kind === "product" && data.product
              ? { ...data.product, model: data.model, latency_ms: data.latency_ms }
              : undefined;
          recordTurn({
            id: `${Date.now()}`,
            badge:
              liveModeRef.current === "screen"
                ? "Screen Share · gemma4"
                : data.kind === "bill"
                  ? "Live Bill · gemma4"
                  : data.kind === "product"
                    ? "Live Packet · gemma4"
                    : "Live Camera · gemma4",
            userText: data.transcript,
            replyText: data.summary,
            detailText: data.detail || null,
            codeBlock: data.code || null,
            sourceLabel: data.source_label || null,
            sourceUrl: data.source_url || null,
            latencyMs: data.latency_ms,
            model: data.model,
            previewUrl,
            bill: data.kind === "bill" && data.bill ? { mode: "scanned", data: data.bill } : undefined,
            productScan: prodScan,
          });
          inFlightRef.current = false;
          speakReply(data.summary, data.detected_language);
          return;
        }

        if (!audioBlob || audioBlob.size < 900) {
          inFlightRef.current = false;
          if (liveActiveRef.current && !mutedRef.current) void startListeningRef.current();
          else setOrbState("idle");
          return;
        }

        const form = new FormData();
        form.append("file", audioBlob, `studio.${ext}`);
        form.append("language_code", selectedLangRef.current.code);
        if (historyRef.current.length > 0) {
          form.append("history", JSON.stringify(historyRef.current));
        }
        if (activeDraftRef.current?.title.trim()) {
          form.append("current_form", JSON.stringify(activeDraftRef.current));
        }
        if (activeBillRef.current?.items?.length) {
          form.append("current_bill", JSON.stringify(activeBillRef.current));
        }
        const res = await fetch(`${API_BASE}/api/v1/studio/voice-extract`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          body: form,
        });
        if (!res.ok) {
          if (res.status === 422 && liveActiveRef.current) {
            inFlightRef.current = false;
            if (!mutedRef.current) void startListeningRef.current();
            return;
          }
          const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          throw new Error(err?.error?.message || `Voice parse failed (${res.status})`);
        }
        const data = (await res.json()) as StudioExtractResponse;
        inFlightRef.current = false;
        handleExtractPayload(data);
      } catch (err) {
        inFlightRef.current = false;
        setError(err instanceof Error ? err.message : "Could not process live turn.");
        if (liveActiveRef.current && !mutedRef.current) {
          window.setTimeout(() => void startListeningRef.current(), 650);
        } else {
          setOrbState("idle");
        }
      }
    },
    [captureVisualFrame, checkGuestLimit, ensureAuth, handleExtractPayload, recordTurn, speakReply]
  );

  const startListening = useCallback(async () => {
    if (!liveActiveRef.current || mutedRef.current) return;
    stopAudioLoop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (!liveActiveRef.current || mutedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      audioStreamRef.current = stream;
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      audioCtxRef.current = ctx;
      const td = new Uint8Array(analyser.fftSize);

      const mime = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      const actualMime = recorder.mimeType || mime || "audio/webm";
      const ext = actualMime.includes("mp4") ? "mp4" : actualMime.includes("ogg") ? "ogg" : "webm";
      const chunks: Blob[] = [];
      let speechStarted = false;
      const startedAt = Date.now();
      let lastVoiceAt = Date.now();
      let onsetAt: number | null = null;
      const noise: number[] = [];
      let threshold = 0.24;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (audioStreamRef.current === stream) audioStreamRef.current = null;
        if (!liveActiveRef.current) return;
        if (!speechStarted || chunks.length === 0) {
          if (!mutedRef.current) void startListeningRef.current();
          return;
        }
        const cleanMime = actualMime.split(";", 1)[0].trim().toLowerCase() || "audio/webm";
        void sendLiveTurn(new Blob(chunks, { type: cleanMime }), ext);
      };

      const tick = () => {
        if (!liveActiveRef.current || mutedRef.current) return;
        analyser.getByteTimeDomainData(td);
        let sq = 0;
        for (let i = 0; i < td.length; i++) {
          const v = (td[i] - 128) / 128;
          sq += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sq / td.length) * 7.5);
        setAudioLevel(rms);
        const now = Date.now();
        const elapsed = now - startedAt;
        if (elapsed < 380) {
          if (rms < 0.55) noise.push(rms);
          const avg = noise.length ? noise.reduce((a, b) => a + b, 0) / noise.length : 0.05;
          threshold = Math.min(0.52, Math.max(0.2, avg * 2.2 + 0.08));
        } else if (!speechStarted) {
          if (rms > threshold) {
            if (onsetAt === null) onsetAt = now;
            else if (now - onsetAt >= 120) {
              speechStarted = true;
              lastVoiceAt = now;
              speechStartedRef.current = true;
              setHeardSpeech(true);
            }
          } else {
            onsetAt = null;
          }
        } else if (rms > threshold * 0.78) {
          lastVoiceAt = now;
        }
        if (
          recorder.state === "recording" &&
          ((speechStarted && now - lastVoiceAt > 1050) || elapsed > 26000)
        ) {
          recorder.stop();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      recorder.start(250);
      recorderRef.current = recorder;
      setOrbState("listening");
      tick();
    } catch {
      setError("Microphone permission denied or unavailable.");
      setOrbState("idle");
    }
  }, [sendLiveTurn, stopAudioLoop]);
  startListeningRef.current = startListening;

  const startCall = useCallback(
    async (mode: LiveMode = "voice") => {
      unlockAudio();
      setError(null);
      if (!(await ensureAuth())) return;
      setLiveActive(true);
      liveActiveRef.current = true;
      setOverlayVisible(true);
      setOverlaySize("pip");
      setMuted(false);
      mutedRef.current = false;
      if (mode !== "voice") {
        await attachVisualMode(mode);
      }
      await startListening();
    },
    [attachVisualMode, ensureAuth, startListening]
  );

  const switchMode = useCallback(
    async (mode: LiveMode) => {
      unlockAudio();
      setError(null);
      if (!liveActiveRef.current) {
        await startCall(mode);
        return;
      }
      const ok = await attachVisualMode(mode);
      if (ok && overlaySize === "pill") setOverlaySize("pip");
    },
    [attachVisualMode, overlaySize, startCall]
  );

  const endCall = useCallback(() => {
    liveActiveRef.current = false;
    setLiveActive(false);
    setOverlayVisible(false);
    inFlightRef.current = false;
    stopPlayback();
    stopAudioLoop();
    stopVisualStream();
    setLiveMode("voice");
    liveModeRef.current = "voice";
    if (pipWinRef.current && !pipWinRef.current.closed) {
      pipWinRef.current.close();
      pipWinRef.current = null;
      setPipOpen(false);
    }
    activeBillRef.current = null;
    setOrbState("idle");
  }, [stopAudioLoop, stopPlayback, stopVisualStream]);

  // OS-level Always-On-Top Floating Window (Chrome/Edge Document PiP API) — floats OVER LeetCode, Zoom, X, Gmail!
  const openAlwaysOnTopPip = async (silent = false) => {
    const docPip = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;
    if (!docPip) {
      if (!silent) {
        setError(
          "Float-on-top window requires Chrome or Edge desktop — in-tab glass overlay stays active."
        );
      }
      return;
    }
    try {
      if (pipWinRef.current && !pipWinRef.current.closed) {
        pipWinRef.current.focus();
        return;
      }
      const win = await docPip.requestWindow({ width: 360, height: 340 });
      pipWinRef.current = win;
      setPipOpen(true);
      win.document.title = "NEXORA Live";
      win.document.body.style.cssText =
        "margin:0;background:#0e1116;color:#fff;font-family:system-ui,-apple-system,sans-serif;padding:10px 12px;display:flex;flex-direction:column;gap:8px;height:100vh;box-sizing:border-box;";
      win.document.body.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;opacity:0.9;">
            <span style="width:7px;height:7px;border-radius:99px;background:#34d399;display:inline-block;"></span>
            NEXORA Live
          </span>
          <span id="nx-state" style="font-size:10px;color:#94a3b8;">Listening…</span>
        </div>
        <div id="nx-reply" style="flex:1;overflow:auto;font-size:12px;line-height:1.45;display:flex;flex-direction:column;gap:6px;">
          <span style="color:#94a3b8;">Listening — speak or snap anything. Only replies & images appear here.</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button id="nx-snap" style="flex:1;border:0;border-radius:99px;padding:6px 10px;font-size:11px;font-weight:700;background:#fff;color:#11141B;cursor:pointer;">Snap & Ask</button>
          <button id="nx-mute" style="border:0;border-radius:99px;padding:6px 12px;font-size:11px;font-weight:700;background:rgba(255,255,255,0.14);color:#fff;cursor:pointer;">Mute</button>
          <button id="nx-end" style="border:0;border-radius:99px;padding:6px 12px;font-size:11px;font-weight:700;background:#dc2626;color:#fff;cursor:pointer;">End</button>
        </div>
      `;
      win.document.getElementById("nx-snap")?.addEventListener("click", () => {
        stopPlayback();
        stopAudioLoop();
        void sendLiveTurn(null);
      });
      win.document.getElementById("nx-mute")?.addEventListener("click", () => toggleMute());
      win.document.getElementById("nx-end")?.addEventListener("click", () => endCall());
      win.addEventListener("pagehide", () => {
        pipWinRef.current = null;
        setPipOpen(false);
      });
    } catch {
      if (!silent) setError("Could not open float-on-top window.");
    }
  };
  openPipRef.current = openAlwaysOnTopPip;

  // Keep OS-level PiP mini-window synced live with state & replies!
  useEffect(() => {
    const win = pipWinRef.current;
    if (!win || win.closed) return;
    const st = win.document.getElementById("nx-state");
    const rp = win.document.getElementById("nx-reply");
    const mt = win.document.getElementById("nx-mute");
    if (st) {
      st.textContent =
        orbState === "thinking"
          ? "Thinking…"
          : orbState === "speaking"
            ? "Speaking"
            : muted
              ? "Muted"
              : liveMode === "screen"
                ? "Watching screen"
                : liveMode === "camera"
                  ? "Watching camera"
                  : "Listening";
    }
    if (rp && (lastArtifact?.replyText || lastArtifact?.previewUrl)) {
      rp.innerHTML = "";
      if (lastArtifact.previewUrl) {
        const img = win.document.createElement("img");
        img.src = lastArtifact.previewUrl;
        img.alt = "Captured view";
        img.style.cssText =
          "width:100%;max-height:150px;object-fit:contain;border-radius:10px;background:#07090d;";
        rp.appendChild(img);
      }
      if (lastArtifact.userText) {
        const you = win.document.createElement("div");
        you.style.cssText = "font-size:10px;color:#93c5fd;font-weight:600;";
        you.textContent = `You: "${lastArtifact.userText}"`;
        rp.appendChild(you);
      }
      if (lastArtifact.replyText) {
        const ai = win.document.createElement("div");
        ai.style.cssText = "font-size:12px;color:#f8fafc;line-height:1.42;font-weight:600;";
        ai.textContent = lastArtifact.replyText;
        rp.appendChild(ai);
      }
      if (lastArtifact.detailText) {
        const dt = win.document.createElement("div");
        dt.style.cssText = "font-size:11px;color:#e2e8f0;line-height:1.42;white-space:pre-wrap;";
        dt.textContent = lastArtifact.detailText;
        rp.appendChild(dt);
      }
      if (lastArtifact.sourceUrl) {
        const lnk = win.document.createElement("a");
        lnk.href = lastArtifact.sourceUrl;
        lnk.target = "_blank";
        lnk.rel = "noreferrer";
        lnk.textContent = `${lastArtifact.sourceLabel || "Open"} ↗`;
        lnk.style.cssText =
          "display:inline-flex;align-self:flex-start;padding:5px 10px;border-radius:99px;background:#0284c7;color:#fff;font-size:11px;font-weight:700;text-decoration:none;";
        rp.appendChild(lnk);
      }
      if (lastArtifact.codeBlock) {
        const bar = win.document.createElement("div");
        bar.style.cssText =
          "display:flex;align-items:center;justify-content:space-between;margin-top:6px;padding:4px 8px;border-radius:8px 8px 0 0;background:#161b26;font-size:10px;font-weight:700;color:#6ee7b7;";
        const lbl = win.document.createElement("span");
        lbl.textContent = "Code Solution";
        const copyBtn = win.document.createElement("button");
        copyBtn.textContent = "Copy";
        copyBtn.style.cssText =
          "border:0;border-radius:4px;padding:2px 7px;font-size:10px;font-weight:700;background:rgba(255,255,255,0.16);color:#fff;cursor:pointer;";
        const codeText = lastArtifact.codeBlock;
        copyBtn.addEventListener("click", () => {
          void win.navigator.clipboard?.writeText(codeText).then(() => {
            copyBtn.textContent = "Copied!";
            win.setTimeout(() => {
              copyBtn.textContent = "Copy";
            }, 1400);
          });
        });
        bar.appendChild(lbl);
        bar.appendChild(copyBtn);
        rp.appendChild(bar);
        const pre = win.document.createElement("pre");
        pre.style.cssText =
          "margin:0;padding:8px;border-radius:0 0 8px 8px;background:#0b0f17;color:#a7f3d0;font-size:10px;overflow:auto;max-height:175px;white-space:pre;";
        pre.textContent = lastArtifact.codeBlock;
        rp.appendChild(pre);
      }
    }
    if (mt) mt.textContent = muted ? "Unmute" : "Mute";
  }, [lastArtifact, liveMode, muted, orbState]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    setMuted(next);
    mutedRef.current = next;
    if (next) {
      stopPlayback();
      stopAudioLoop();
      setOrbState("idle");
    } else if (liveActiveRef.current) {
      void startListening();
    }
  }, [startListening, stopAudioLoop, stopPlayback]);

  const interruptAndListen = useCallback(() => {
    unlockAudio();
    if (!liveActiveRef.current) {
      void startCall(liveModeRef.current);
      return;
    }
    stopPlayback();
    stopAudioLoop();
    if (!mutedRef.current) void startListening();
  }, [startCall, startListening, stopAudioLoop, stopPlayback]);

  const runVoicePrompt = useCallback(
    async (prompt: string) => {
      unlockAudio();
      if (!(await ensureAuth()) || !checkGuestLimit()) return;
      setOverlayVisible(true);
      setOrbState("thinking");
      setError(null);
      try {
        const data = await apiRequest<StudioExtractResponse>("/api/v1/studio/extract", {
          method: "POST",
          body: JSON.stringify({
            prompt,
            language_code: selectedLangRef.current.code,
            current_form: activeDraftRef.current?.title.trim() ? activeDraftRef.current : null,
            current_bill: activeBillRef.current?.items?.length ? activeBillRef.current : null,
            history: historyRef.current,
          }),
        });
        handleExtractPayload(data);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Could not run command.");
        setOrbState("idle");
      }
    },
    [checkGuestLimit, ensureAuth, handleExtractPayload]
  );

  const analyzeImageFile = useCallback(
    async (file: File, question?: string) => {
      unlockAudio();
      if (!(await ensureAuth())) return;
      setOverlayVisible(true);
      setAnalyzing(true);
      setOrbState("thinking");
      setError(null);
      try {
        const form = new FormData();
        form.append("file", file);
        form.append("question", (question || pendingPhotoQRef.current).trim());
        form.append(
          "language_code",
          selectedLangRef.current.code === "unknown" ? "en-IN" : selectedLangRef.current.code
        );
        const token = getStoredToken();
        const res = await fetch(`${API_BASE}/api/v1/studio/analyze-image`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          body: form,
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          throw new Error(err?.error?.message || `Photo scan failed (${res.status})`);
        }
        const out = (await res.json()) as StudioImageAnalyzeOut;
        pendingPhotoQRef.current = "";
        const previewUrl = URL.createObjectURL(file);
        const prodScan: ScannedProductDraft | undefined =
          out.kind === "product" && out.product
            ? { model: out.model, ...out.product, latency_ms: out.latency_ms }
            : undefined;
        recordTurn({
          id: `${Date.now()}`,
          badge:
            out.kind === "bill"
              ? "Bill scanned · gemma4"
              : out.kind === "product"
                ? "Packet scanned · gemma4"
                : "Vision · gemma4",
          userText: question || file.name,
          replyText: out.summary,
          latencyMs: out.latency_ms,
          model: out.model,
          previewUrl,
          bill: out.kind === "bill" && out.bill ? { mode: "scanned", data: out.bill } : undefined,
          productScan: prodScan,
        });
        speakReply(out.summary, selectedLangRef.current.code === "hi-IN" ? "hi-IN" : "en-IN");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not analyze photo.");
        setOrbState("idle");
      } finally {
        setAnalyzing(false);
      }
    },
    [ensureAuth, recordTurn, speakReply]
  );

  const uploadKnowledgeDoc = useCallback(
    async (file: File) => {
      unlockAudio();
      if (!(await ensureAuth())) return;
      setOverlayVisible(true);
      setAnalyzing(true);
      setError(null);
      try {
        const form = new FormData();
        form.append("file", file);
        const token = getStoredToken();
        const res = await fetch(`${API_BASE}/api/v1/knowledge/upload`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          body: form,
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          throw new Error(err?.error?.message || `Upload failed (${res.status})`);
        }
        const doc = (await res.json()) as {
          doc_code: string;
          title: string;
          section_count: number;
          embedding_model: string;
        };
        const msg = `Indexed '${doc.title}' (${doc.section_count} sections) into Knowledge Base! Ask me anything from it now.`;
        recordTurn({
          id: `${Date.now()}`,
          badge: `Knowledge · ${doc.embedding_model}`,
          userText: file.name,
          replyText: msg,
        });
        speakReply(msg, "en-IN");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not upload document.");
      } finally {
        setAnalyzing(false);
      }
    },
    [ensureAuth, recordTurn, speakReply]
  );

  const commitDraftAction = async () => {
    const draft = lastArtifact?.actionDraft;
    if (!draft) return;
    setSavingAction(true);
    try {
      await apiRequest("/api/v1/studio/commit", {
        method: "POST",
        body: JSON.stringify({
          ...draft,
          contact_hint: draft.contact_hint || null,
          email_to: draft.email_to || null,
          email_subject: draft.email_subject || null,
          email_body: draft.email_body || null,
          source: "voice",
          speak_confirmation: false,
        }),
      });
      activeDraftRef.current = null;
      setLastArtifact((prev) =>
        prev && prev.actionDraft
          ? { ...prev, actionDraft: { ...prev.actionDraft, saved: true } }
          : prev
      );
      speakReply("Saved to your workspace!", "en-IN");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save action.");
    } finally {
      setSavingAction(false);
    }
  };

  // Drag handlers so seller can move transparent PiP anywhere on screen
  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button,input,a")) return;
    const origX = dragPos?.x ?? Math.max(12, window.innerWidth - 380);
    const origY = dragPos?.y ?? Math.max(12, window.innerHeight - 360);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX, origY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const nx = Math.max(8, Math.min(window.innerWidth - 180, dragRef.current.origX + (e.clientX - dragRef.current.startX)));
    const ny = Math.max(8, Math.min(window.innerHeight - 80, dragRef.current.origY + (e.clientY - dragRef.current.startY)));
    setDragPos({ x: nx, y: ny });
  };
  const onDragEnd = () => {
    dragRef.current = null;
  };

  const flipCamera = async () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    if (liveMode === "camera") {
      await attachVisualMode("camera", next);
    }
  };

  const overlayBg = "rgba(17, 20, 27, 0.44)";
  const onStudioPage = pathname === "/studio" || pathname === "/ask";
  const stateLabel =
    orbState === "thinking"
      ? "Thinking…"
      : orbState === "speaking"
        ? "Speaking — talk to interrupt"
        : muted
          ? "Muted"
          : heardSpeech
            ? "Hearing you…"
            : liveMode === "screen"
              ? "Watching screen…"
              : liveMode === "camera"
                ? "Watching camera…"
                : liveActive
                  ? "Listening live…"
                  : "Live overlay ready";

  return (
    <LiveAssistantContext.Provider
      value={{
        liveActive,
        liveMode,
        orbState,
        muted,
        speakBack,
        audioLevel,
        heardSpeech,
        selectedLang,
        lastArtifact,
        savedHistory,
        historyLoading,
        error,
        analyzing,
        guestTurnsUsed,
        freeGuestLimit: FREE_GUEST_TURNS,
        setSelectedLang,
        setSpeakBack,
        startCall,
        switchMode,
        endCall,
        toggleMute,
        interruptAndListen,
        runVoicePrompt,
        analyzeImageFile,
        uploadKnowledgeDoc,
        refreshHistory,
        clearHistory,
        replayText: (text: string, langCode?: string) =>
          speakReply(text, langCode || selectedLangRef.current.code),
        clearError: () => setError(null),
        showOverlay: () => setOverlayVisible(true),
        openPopOut: () => void openAlwaysOnTopPip(),
      }}
    >
      {children}

      {/* Persistent Audio Engine — stays alive across ALL route navigations! */}
      <audio ref={audioOutRef} className="hidden" />

      {/* Always-mounted offscreen frame decoder so camera/screen capture keeps working when PiP hides the in-page card */}
      <video
        ref={captureVideoRef}
        playsInline
        muted
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] top-0 h-px w-px opacity-0"
      />

      {/* Global Floating Transparent Glass Overlay — shown ONLY after leaving /studio or /ask (and hidden when OS PiP is open) */}
      {overlayVisible && !pipOpen && !onStudioPage && (
        <div
          className={`fixed z-[80] overflow-hidden rounded-3xl border border-white/25 text-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.6)] backdrop-blur-xl transition-[width,max-height] duration-200 ${
            overlaySize === "pill"
              ? "w-auto"
              : overlaySize === "wide"
                ? "w-[min(94vw,440px)]"
                : "w-[min(92vw,345px)]"
          }`}
          style={{
            backgroundColor: overlayBg,
            ...(dragPos
              ? { left: dragPos.x, top: dragPos.y }
              : { right: 16, bottom: 16 }),
          }}
        >
          {/* Draggable Glass Header */}
          <div
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            className="flex cursor-grab items-center justify-between gap-2 border-b border-white/15 px-3 py-2 active:cursor-grabbing"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  liveActive ? "animate-pulse bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <span className="truncate text-[11px] font-bold tracking-wide">
                {overlaySize === "pill" ? stateLabel : "NEXORA Live"}
              </span>
              {liveActive && (
                <span className="h-1 w-8 overflow-hidden rounded-full bg-white/20">
                  <span
                    className="block h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${Math.round(audioLevel * 100)}%` }}
                  />
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void openAlwaysOnTopPip()}
                title="Pop out over LeetCode / X / any window (Chrome/Edge Always-on-Top)"
                className={`inline-flex h-6 items-center gap-1 rounded-full px-2 text-[9px] font-bold transition ${
                  pipOpen ? "bg-sky-400 text-[#11141B]" : "bg-white/10 hover:bg-white/20"
                }`}
              >
                <ExternalLink className="h-2.5 w-2.5" />
                {overlaySize !== "pill" && (pipOpen ? "On Top" : "Pop Out")}
              </button>
              <button
                type="button"
                onClick={() =>
                  setOverlaySize((s) => (s === "pill" ? "pip" : s === "pip" ? "wide" : "pill"))
                }
                title="Resize transparent overlay"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                {overlaySize === "pill" ? (
                  <Maximize2 className="h-3 w-3" />
                ) : (
                  <Minimize2 className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                onClick={endCall}
                title="End live overlay"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-red-500/80 hover:bg-red-500"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Full Glass PiP Body */}
          {overlaySize !== "pill" && (
            <div className="max-h-[70vh] space-y-2.5 overflow-y-auto p-3">
              {/* Live Camera / Screen Share Viewfinder */}
              {(liveMode === "camera" || liveMode === "screen") && (
                <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black/50">
                  <video
                    ref={previewVideoRef}
                    playsInline
                    muted
                    className={`max-h-56 w-full object-cover ${
                      liveMode === "camera" && facingMode === "user" ? "scale-x-[-1]" : ""
                    }`}
                  />
                  <div className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-sm">
                    {liveMode === "screen" ? (
                      <>
                        <MonitorUp className="h-3 w-3 text-sky-300" /> Screen Share
                      </>
                    ) : (
                      <>
                        <Video className="h-3 w-3 text-emerald-300" /> Camera
                      </>
                    )}
                  </div>
                  <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
                    {liveMode === "camera" && (
                      <button
                        type="button"
                        onClick={() => void flipCamera()}
                        aria-label="Flip camera"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 hover:bg-black/80"
                      >
                        <SwitchCamera className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        stopPlayback();
                        stopAudioLoop();
                        void sendLiveTurn(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#111513] shadow"
                    >
                      <Camera className="h-3 w-3" /> Snap &amp; Ask
                    </button>
                  </div>
                </div>
              )}

              {liveMode === "screen" && !pipOpen && (
                <p className="rounded-xl border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[10px] font-medium text-sky-100">
                  Tip: Click <strong>Pop Out</strong> above, then switch to LeetCode / X / Gmail — I will float on top &amp; read it live!
                </p>
              )}

              {/* Live Spoken Caption & Status */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-white/75">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {orbState === "thinking" || analyzing ? (
                      <Loader2 className="h-3 w-3 animate-spin text-amber-300" />
                    ) : orbState === "speaking" ? (
                      <Volume2 className="h-3 w-3 text-sky-300" />
                    ) : (
                      <Mic className="h-3 w-3 text-emerald-300" />
                    )}
                    {stateLabel}
                  </span>
                  {lastArtifact?.latencyMs ? (
                    <span className="font-mono text-white/60">{lastArtifact.latencyMs} ms</span>
                  ) : null}
                </div>

                {error && (
                  <p className="rounded-xl bg-red-500/80 px-2.5 py-1 text-[11px] font-semibold">
                    {error}
                  </p>
                )}

                {lastArtifact && (
                  <div className="space-y-1.5 rounded-2xl border border-white/15 bg-white/10 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-1 text-[10px] text-white/70">
                      <span className="rounded-full bg-white/15 px-2 py-0.5 font-bold text-white">
                        {lastArtifact.badge}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {lastArtifact.sourceUrl && (
                          <a
                            href={lastArtifact.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-sky-300 hover:underline"
                          >
                            {lastArtifact.sourceLabel || "Source"} <ArrowUpRight className="h-2.5 w-2.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => speakReply(lastArtifact.replyText, selectedLangRef.current.code)}
                          title="Replay spoken answer"
                          className="rounded-full bg-white/15 px-1.5 py-0.5 text-[9px] font-bold text-white hover:bg-white/25"
                        >
                          Replay
                        </button>
                      </div>
                    </div>
                    {lastArtifact.userText && (
                      <p className="text-[10px] font-semibold text-sky-200/95">
                        You: &ldquo;{lastArtifact.userText}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] leading-snug text-white/95">
                      {lastArtifact.replyText}
                    </p>

                    {lastArtifact.detailText && (
                      <div className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/25 p-2 text-[10px] leading-relaxed text-white/90">
                        {lastArtifact.detailText}
                      </div>
                    )}

                    {lastArtifact.codeBlock && (
                      <div className="overflow-hidden rounded-xl border border-emerald-400/25 bg-[#0A0E16]">
                        <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1 text-[9px] font-bold text-emerald-300">
                          <span>Code Solution</span>
                          <button
                            type="button"
                            onClick={() => void navigator.clipboard?.writeText(lastArtifact.codeBlock || "")}
                            className="rounded bg-white/10 px-1.5 py-0.5 text-white hover:bg-white/20"
                          >
                            Copy
                          </button>
                        </div>
                        <pre className="max-h-44 overflow-auto p-2.5 font-mono text-[10px] leading-relaxed text-emerald-100">
                          {lastArtifact.codeBlock}
                        </pre>
                      </div>
                    )}

                    {/* Live Storefront Artifact */}
                    {lastArtifact.storeArtifact && (
                      <div className="rounded-xl bg-white text-[#141110]">
                        <StudioStoreArtifact
                          config={lastArtifact.storeArtifact.config}
                          storefrontPath={lastArtifact.storeArtifact.storefrontPath}
                        />
                      </div>
                    )}

                    {/* Live Bill Artifact */}
                    {lastArtifact.bill && (
                      <div className="rounded-xl bg-white/95 p-1 text-[#141110]">
                        <StudioBillCard
                          mode={lastArtifact.bill.mode}
                          data={lastArtifact.bill.data}
                          onSaved={(invNo, totalInr) => {
                            speakReply(`Saved invoice ${invNo} for ₹${totalInr.toFixed(0)}.`, "en-IN");
                          }}
                        />
                      </div>
                    )}

                    {/* Live Product Packet Artifact */}
                    {lastArtifact.productScan && (
                      <div className="rounded-xl bg-white/95 p-1 text-[#141110]">
                        <StudioProductScanCard
                          scan={lastArtifact.productScan}
                          previewUrl={lastArtifact.previewUrl}
                          shopSlug={activeWorkspace?.workspace_slug || "kaveri-retail-demo"}
                          onSaved={(name) => speakReply(`Saved ${name} to inventory!`, "en-IN")}
                        />
                      </div>
                    )}

                    {/* Live Action Draft Confirm */}
                    {lastArtifact.actionDraft && !lastArtifact.actionDraft.saved && (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          disabled={savingAction}
                          onClick={() => void commitDraftAction()}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#141110]"
                        >
                          <Send className="h-3 w-3" /> Save: {lastArtifact.actionDraft.title}
                        </button>
                        <LiveActionButtons
                          draft={lastArtifact.actionDraft}
                          compact
                          onStatus={(m) => speakReply(m, "en-IN")}
                        />
                      </div>
                    )}
                    {lastArtifact.actionDraft?.saved && (
                      <div className="space-y-1.5">
                        <p className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Saved to workspace
                        </p>
                        <LiveActionButtons
                          draft={lastArtifact.actionDraft}
                          compact
                          onStatus={(m) => speakReply(m, "en-IN")}
                        />
                      </div>
                    )}

                    {/* Khata Saved Pill */}
                    {lastArtifact.khataSaved && (
                      <Link
                        href="/vyapar"
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-1 text-[10px] font-bold text-emerald-200"
                      >
                        Ledger: {lastArtifact.khataSaved.party_name} · ₹
                        {lastArtifact.khataSaved.amount_inr} → Admin Access
                      </Link>
                    )}

                    {/* External App / WhatsApp Draft Link */}
                    {lastArtifact.openAction?.target === "external" && (
                      <a
                        href={lastArtifact.openAction.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        {lastArtifact.openAction.label} <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Quick Continuous Mode Switcher (Never drops voice call!) */}
              <div className="flex items-center justify-between gap-1.5 border-t border-white/15 pt-2">
                <button
                  type="button"
                  onClick={() => void switchMode("voice")}
                  className={`flex-1 rounded-full px-2 py-1.5 text-[10px] font-bold transition ${
                    liveMode === "voice" ? "bg-white text-[#111513]" : "bg-white/10 hover:bg-white/20"
                  }`}
                >
                  Voice
                </button>
                <button
                  type="button"
                  onClick={() => void switchMode("camera")}
                  className={`flex-1 rounded-full px-2 py-1.5 text-[10px] font-bold transition ${
                    liveMode === "camera"
                      ? "bg-emerald-400 text-[#111513]"
                      : "bg-white/10 hover:bg-white/20"
                  }`}
                >
                  Camera
                </button>
                <button
                  type="button"
                  onClick={() => void switchMode("screen")}
                  className={`flex-1 rounded-full px-2 py-1.5 text-[10px] font-bold transition ${
                    liveMode === "screen"
                      ? "bg-sky-400 text-[#111513]"
                      : "bg-white/10 hover:bg-white/20"
                  }`}
                >
                  Screen
                </button>
                <button
                  type="button"
                  onClick={() => setSpeakBack((v) => !v)}
                  title={speakBack ? "Mute AI voice" : "Unmute AI voice"}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  {speakBack ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  title={muted ? "Unmute mic" : "Mute mic"}
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${
                    muted ? "bg-white text-[#111513]" : "bg-white/10 hover:bg-white/20"
                  }`}
                >
                  {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={endCall}
                  title="End call"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 hover:bg-red-500"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </LiveAssistantContext.Provider>
  );
}
