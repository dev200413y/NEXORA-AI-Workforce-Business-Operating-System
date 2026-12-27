"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  ArrowUpRight,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileUp,
  ImagePlus,
  ListChecks,
  Loader2,
  Mail,
  Mic,
  Plus,
  Send,
  Square,
  UserCheck,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { HalfScreenCameraSheet } from "@/components/half-screen-camera-sheet";
import {
  LiveVideoCallModal,
  type LiveVideoTurnResult,
} from "@/components/live-video-call-modal";
import { StudioBillCard, type StudioBillData } from "@/components/studio-bill-card";
import { StudioLoginModal } from "@/components/studio-login-modal";
import { StudioStoreArtifact } from "@/components/studio-store-artifact";
import {
  StudioProductScanCard,
  type ScannedProductDraft,
} from "@/components/studio-product-scan-card";
import { VoiceOrb, type OrbState } from "@/components/voice-orb";
import { apiRequest, ApiError, formatRelativeTime, getStoredToken } from "@/lib/api";
import type {
  ActionTask,
  Paginated,
  StoreConfigData,
  StudioCaptureResponse,
  StudioExtractResponse,
  StudioImageAnalyzeOut,
} from "@/lib/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

const LANGUAGES = [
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

type TaskType = "task" | "follow_up" | "reminder" | "gmail_draft";
type Priority = "low" | "medium" | "high";

interface InlineActionDraft {
  id: string;
  task_type: TaskType;
  title: string;
  due_label: string;
  priority: Priority;
  contact_hint: string;
  email_to: string;
  email_subject: string;
  email_body: string;
  source: "voice" | "text";
  language_code: string;
  raw_prompt: string;
  provider_mode: string;
  model_id: string;
  latency_ms: number;
  saved?: boolean;
}

interface ChatItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  imageUrl?: string;
  badge?: string;
  model?: string;
  latencyMs?: number;
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  needsPhoto?: boolean;
  photoPurpose?: "bill" | "product" | "general" | null;
  actionDraft?: InlineActionDraft;
  bill?: { mode: "scanned" | "draft"; data: StudioBillData };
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
  productScan?: ScannedProductDraft;
  scanPreviewUrl?: string;
}

const STARTERS = [
  {
    label: "Build store website (glm5.3)",
    prompt: "Meri organic kirana store ki website bana do — sage green theme, 30 min delivery",
  },
  {
    label: "Check supplier bill rates",
    prompt: "Is bill mein dekh kis rate pe saman aaya",
  },
  {
    label: "Create a bill by voice",
    prompt: "Ramesh ko 5 biscuit 10 rupaye aur 2 tel 140 rupaye ka bill bana do",
  },
  {
    label: "Live weather + news",
    prompt: "Delhi mein abhi weather kitna hai?",
  },
];

export default function NexoraStudioPage() {
  const { loading, user, activeWorkspace, demoLogin } = useAuth();
  const autoDemoAttemptedRef = useRef(false);

  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0]);
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [liveCallActive, setLiveCallActive] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micThreshold, setMicThreshold] = useState(0.22);
  const [heardSpeech, setHeardSpeech] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [speakBack, setSpeakBack] = useState(true);

  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [tasks, setTasks] = useState<ActionTask[]>([]);
  const [tasksDrawerOpen, setTasksDrawerOpen] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);

  // Non-blocking half-screen Camera & Upload sheet + Gemini Live-style video call
  const [cameraOpen, setCameraOpen] = useState(false);
  const [videoCallOpen, setVideoCallOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const docUploadRef = useRef<HTMLInputElement | null>(null);
  const imgUploadRef = useRef<HTMLInputElement | null>(null);
  const [cameraPurpose, setCameraPurpose] = useState<"bill" | "product" | "general" | null>(null);
  const [pendingPhotoQuestion, setPendingPhotoQuestion] = useState("");
  const [analyzingImage, setAnalyzingImage] = useState(false);

  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<InlineActionDraft | null>(null);
  const FREE_GUEST_TURNS = 10;
  const [guestTurnsUsed, setGuestTurnsUsed] = useState(0);

  useEffect(() => {
    try {
      const raw = Number(window.localStorage.getItem("nexora_guest_turns") || "0");
      if (Number.isFinite(raw) && raw > 0) setGuestTurnsUsed(raw);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const checkGuestLimit = (): boolean => {
    if (!activeWorkspace?.is_demo) return true;
    if (guestTurnsUsed >= FREE_GUEST_TURNS) {
      setShowLoginModal(true);
      setError("Free explore limit reached — sign in to continue with unlimited workspace access.");
      return false;
    }
    const next = guestTurnsUsed + 1;
    setGuestTurnsUsed(next);
    try {
      window.localStorage.setItem("nexora_guest_turns", String(next));
    } catch {
      // Ignore storage errors
    }
    return true;
  };

  // Refs prevent stale closures inside continuous live voice loops
  const selectedLangRef = useRef(selectedLang);
  selectedLangRef.current = selectedLang;
  const speakBackRef = useRef(speakBack);
  speakBackRef.current = speakBack;
  const activeDraftRef = useRef<InlineActionDraft | null>(null);
  activeDraftRef.current = activeDraft;
  const pendingPhotoQuestionRef = useRef("");
  const hasUploadedPhotoRef = useRef(false);
  const chatHistoryRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioOutRef = useRef<HTMLAudioElement | null>(null);
  const speechStartedRef = useRef(false);
  const lastVoiceAtRef = useRef<number>(0);
  const listenStartedAtRef = useRef<number>(0);
  const liveCallRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const startListeningTurnRef = useRef<() => Promise<void>>(async () => {});
  const bargeInRafRef = useRef<number | null>(null);
  const nudgeTimerRef = useRef<number | null>(null);
  const nudgedOnceRef = useRef(false);

  const scrollToBottom = () => {
    window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
  };

  const pushTurn = (
    userMsg: Omit<ChatItem, "id" | "role">,
    assistantMsg: Omit<ChatItem, "id" | "role">
  ) => {
    chatHistoryRef.current = [
      ...chatHistoryRef.current.slice(-6),
      { role: "user", content: userMsg.text },
      { role: "assistant", content: assistantMsg.text },
    ];
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [
      ...prev.slice(-40),
      { id: `u-${uid}`, role: "user", ...userMsg },
      { id: `a-${uid}`, role: "assistant", ...assistantMsg },
    ]);
    scrollToBottom();
  };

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

  const stopMeter = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
    setHeardSpeech(false);
    speechStartedRef.current = false;
  };

  const interruptAudio = () => {
    if (audioOutRef.current) {
      audioOutRef.current.pause();
      audioOutRef.current.currentTime = 0;
    }
  };

  const clearBargeInAndNudge = () => {
    if (bargeInRafRef.current) {
      cancelAnimationFrame(bargeInRafRef.current);
      bargeInRafRef.current = null;
    }
    if (nudgeTimerRef.current) {
      window.clearTimeout(nudgeTimerRef.current);
      nudgeTimerRef.current = null;
    }
  };

  const releaseBargeInMic = () => {
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
  };

  const stopAllStreams = () => {
    stopMeter();
    clearBargeInAndNudge();
    if (recorderRef.current && recorderRef.current.state === "recording") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stopped recorder
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const endLiveCall = () => {
    liveCallRef.current = false;
    nudgedOnceRef.current = false;
    setLiveCallActive(false);
    interruptAudio();
    stopAllStreams();
    setOrbState("idle");
  };

  const resumeCallOrIdle = () => {
    clearBargeInAndNudge();
    releaseBargeInMic();
    if (liveCallRef.current) {
      window.setTimeout(() => {
        if (liveCallRef.current) void startListeningTurnRef.current();
      }, 240);
    } else {
      setOrbState("idle");
    }
  };

  const startVoiceBargeInMonitor = async () => {
    clearBargeInAndNudge();
    releaseBargeInMic();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
      if (!liveCallRef.current || !audioOutRef.current || audioOutRef.current.paused) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      audioCtxRef.current = ctx;
      const td = new Uint8Array(analyser.fftSize);
      const startedAt = Date.now();
      const echoSamples: number[] = [];
      let bargeThreshold = 0.44;
      let loudStartedAt: number | null = null;
      let quietFrames = 0;

      const watch = () => {
        if (!liveCallRef.current || !audioOutRef.current || audioOutRef.current.paused) return;
        analyser.getByteTimeDomainData(td);
        let sumSq = 0;
        for (let i = 0; i < td.length; i++) {
          const v = (td[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sumSq / td.length) * 7.5);
        setAudioLevel(rms);
        const elapsed = Date.now() - startedAt;
        if (elapsed < 600) {
          echoSamples.push(rms);
          const avgEcho = echoSamples.reduce((a, b) => a + b, 0) / Math.max(1, echoSamples.length);
          bargeThreshold = Math.min(0.75, Math.max(0.42, avgEcho * 1.9 + 0.16));
          setMicThreshold(bargeThreshold);
        } else if (rms > bargeThreshold) {
          quietFrames = 0;
          if (loudStartedAt === null) loudStartedAt = Date.now();
          else if (Date.now() - loudStartedAt >= 240) {
            interruptAudio();
            clearBargeInAndNudge();
            releaseBargeInMic();
            void startListeningTurnRef.current();
            return;
          }
        } else {
          quietFrames += 1;
          if (quietFrames >= 2) loudStartedAt = null;
        }
        bargeInRafRef.current = requestAnimationFrame(watch);
      };
      bargeInRafRef.current = requestAnimationFrame(watch);
    } catch {
      // Tap-to-interrupt fallback
    }
  };

  const streamSpokenText = (text: string, langCode: string) => {
    if (!speakBackRef.current || !text.trim() || !audioOutRef.current) {
      resumeCallOrIdle();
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
      "od-IN",
      "pa-IN",
      "ta-IN",
      "te-IN",
    ];
    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    const ttsLang = hasDevanagari
      ? "hi-IN"
      : supported.includes(langCode) && langCode !== "od-IN"
        ? langCode
        : "en-IN";
    const params = new URLSearchParams({
      text,
      language_code: ttsLang,
      speaker: "simran_enhi_customer",
    });
    setOrbState("speaking");
    audioOutRef.current.src = `${API_BASE}/api/v1/voice/stream-tts?${params.toString()}`;
    audioOutRef.current.onended = () => resumeCallOrIdle();
    audioOutRef.current.onerror = () => resumeCallOrIdle();
    void audioOutRef.current
      .play()
      .then(() => {
        if (liveCallRef.current) void startVoiceBargeInMonitor();
      })
      .catch(() => resumeCallOrIdle());
  };

  const handleExtractResult = (data: StudioExtractResponse, src: "voice" | "text") => {
    let draft: InlineActionDraft | undefined;
    if (data.is_action !== false && data.title.trim()) {
      const id =
        data.is_update && activeDraftRef.current
          ? activeDraftRef.current.id
          : `draft-${Date.now()}`;
      draft = {
        id,
        task_type: data.task_type,
        title: data.title,
        due_label: data.due_label,
        priority: data.priority,
        contact_hint: data.contact_hint || "",
        email_to: data.email_to || "",
        email_subject: data.email_subject || "",
        email_body: data.email_body || "",
        source: src,
        language_code: data.detected_language,
        raw_prompt: data.transcript,
        provider_mode: data.provider_mode,
        model_id: data.model_id,
        latency_ms: data.latency_ms,
      };
      setActiveDraft(draft);
    }

    const badge = data.needs_photo
      ? data.photo_purpose === "bill"
        ? "Bill photo needed"
        : data.photo_purpose === "product"
          ? "Product photo needed"
          : "Photo needed"
      : data.intent === "open_video_call"
        ? "Starting Live Video"
        : data.intent === "open_app" && data.open_action
          ? data.open_action.app_name
          : data.intent === "store_builder"
        ? `Storefront · ${data.model_id}`
        : data.intent === "khata_entry"
          ? "Khata saved"
          : data.intent === "web_lookup"
            ? data.source_label || "Live web"
            : data.intent === "bill_draft"
              ? "Draft bill"
              : data.is_action === false
                ? data.provider_mode === "live_sarvam"
                  ? "Sarvam Live"
                  : "Reply"
                : data.is_update
                  ? "Updated in place"
                  : data.task_type.replace("_", " ");

    pushTurn(
      { text: data.transcript },
      {
        text: data.spoken_confirmation,
        badge,
        model: data.model_id,
        latencyMs: data.latency_ms,
        sourceLabel: data.source_label,
        sourceUrl: data.source_url,
        needsPhoto: Boolean(data.needs_photo),
        photoPurpose: data.photo_purpose || null,
        actionDraft: draft,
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
      }
    );

    // Voice command: "video call chalu karo" -> auto-open full-screen Gemini Live video call!
    if (data.intent === "open_video_call") {
      endLiveCall();
      setCameraOpen(false);
      setVideoCallOpen(true);
      return;
    }

    // Non-blocking half-screen camera drawer! Mic stays live so user can keep talking!
    if (data.needs_photo) {
      pendingPhotoQuestionRef.current = data.transcript;
      setPendingPhotoQuestion(data.transcript);
      setCameraPurpose(data.photo_purpose || "general");
      setCameraOpen(true);
    }
    if (data.should_prompt_login) {
      setShowLoginModal(true);
    }
    if (src === "voice" || data.needs_photo || data.should_prompt_login) {
      streamSpokenText(data.spoken_confirmation, data.detected_language);
    } else {
      setOrbState("idle");
    }
  };

  const processVoiceBlob = async (blob: Blob, ext = "webm") => {
    if (!liveCallRef.current && blob.size < 1200) {
      setOrbState("idle");
      return;
    }
    if (!checkGuestLimit()) {
      resumeCallOrIdle();
      return;
    }
    setOrbState("thinking");
    setError(null);
    try {
      const form = new FormData();
      form.append("file", blob, `studio.${ext}`);
      form.append("language_code", selectedLangRef.current.code);
      form.append("has_photo", hasUploadedPhotoRef.current ? "true" : "false");
      if (chatHistoryRef.current.length > 0) {
        form.append("history", JSON.stringify(chatHistoryRef.current));
      }
      if (activeDraftRef.current?.title.trim()) {
        form.append("current_form", JSON.stringify(activeDraftRef.current));
      }
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/studio/voice-extract`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        body: form,
      });
      if (!res.ok) {
        if (res.status === 422 && liveCallRef.current) {
          resumeCallOrIdle();
          return;
        }
        const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(errBody?.error?.message || `Voice parse failed (${res.status})`);
      }
      const data = (await res.json()) as StudioExtractResponse;
      handleExtractResult(data, "voice");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process voice.");
      resumeCallOrIdle();
    }
  };

  const startListeningTurn = async () => {
    setError(null);
    clearBargeInAndNudge();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 16000,
        },
      });
      streamRef.current = stream;
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      audioCtxRef.current = audioCtx;
      const td = new Uint8Array(analyser.fftSize);

      const preferredMime = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      const actualMime = recorder.mimeType || preferredMime || "audio/webm";
      const fileExt = actualMime.includes("mp4")
        ? "mp4"
        : actualMime.includes("ogg")
          ? "ogg"
          : "webm";
      chunksRef.current = [];
      let discardBecauseNudge = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (streamRef.current === stream) streamRef.current = null;
        const hadSpeech = speechStartedRef.current;
        stopMeter();
        clearBargeInAndNudge();
        if (discardBecauseNudge) return;
        if (!liveCallRef.current) {
          setOrbState("idle");
          return;
        }
        if (!hadSpeech && chunksRef.current.length === 0) {
          resumeCallOrIdle();
          return;
        }
        if (!hadSpeech && Date.now() - listenStartedAtRef.current >= 27000) {
          resumeCallOrIdle();
          return;
        }
        const cleanMime = actualMime.split(";", 1)[0].trim().toLowerCase() || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: cleanMime });
        void processVoiceBlob(blob, fileExt);
      };

      speechStartedRef.current = false;
      listenStartedAtRef.current = Date.now();
      lastVoiceAtRef.current = Date.now();

      const noiseSamples: number[] = [];
      let threshold = 0.24;
      let speechOnsetAt: number | null = null;
      let quietDipFrames = 0;

      if (!nudgedOnceRef.current) {
        nudgeTimerRef.current = window.setTimeout(() => {
          if (
            liveCallRef.current &&
            !speechStartedRef.current &&
            speechOnsetAt === null &&
            recorder.state === "recording"
          ) {
            nudgedOnceRef.current = true;
            discardBecauseNudge = true;
            recorder.stop();
            const msg =
              selectedLangRef.current.code === "hi-IN"
                ? "Main sun rahi hoon — task, bill, photo ya kuch bhi bolo."
                : "I am still listening — tell me a task, bill, or upload a photo.";
            streamSpokenText(msg, selectedLangRef.current.code === "hi-IN" ? "hi-IN" : "en-IN");
          }
        }, 12000);
      }

      const tick = () => {
        if (!liveCallRef.current) return;
        analyser.getByteTimeDomainData(td);
        let sumSq = 0;
        for (let i = 0; i < td.length; i++) {
          const v = (td[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sumSq / td.length) * 7.5);
        setAudioLevel(rms);

        const now = Date.now();
        const elapsed = now - listenStartedAtRef.current;

        if (elapsed < 380) {
          if (rms < 0.55) noiseSamples.push(rms);
          const avgNoise = noiseSamples.length
            ? noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length
            : 0.05;
          threshold = Math.min(0.52, Math.max(0.2, avgNoise * 2.2 + 0.08));
          setMicThreshold(threshold);
        } else if (!speechStartedRef.current) {
          if (rms > threshold) {
            quietDipFrames = 0;
            if (speechOnsetAt === null) speechOnsetAt = now;
            else if (now - speechOnsetAt >= 110) {
              speechStartedRef.current = true;
              nudgedOnceRef.current = false;
              lastVoiceAtRef.current = now;
              setHeardSpeech(true);
              clearBargeInAndNudge();
            }
          } else {
            quietDipFrames += 1;
            if (quietDipFrames >= 3) speechOnsetAt = null;
          }
        } else if (rms > threshold * 0.78) {
          lastVoiceAtRef.current = now;
        }

        const silenceMs = now - lastVoiceAtRef.current;
        if (
          recorder.state === "recording" &&
          ((speechStartedRef.current && silenceMs > 1100) || elapsed > 28000)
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
      liveCallRef.current = false;
      setLiveCallActive(false);
      setError("Microphone permission denied or unavailable.");
      setOrbState("idle");
    }
  };
  startListeningTurnRef.current = startListeningTurn;

  const handleOrbClick = async () => {
    if (!user) {
      try {
        await demoLogin("retail");
      } catch {
        setError("Connecting to NEXORA backend — please try again in a moment.");
        return;
      }
    }
    if (orbState === "speaking") {
      interruptAudio();
      void startListeningTurn();
      return;
    }
    if (orbState === "listening") {
      if (recorderRef.current && recorderRef.current.state === "recording") {
        recorderRef.current.stop();
      }
      return;
    }
    if (audioOutRef.current) {
      audioOutRef.current.src =
        "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
      void audioOutRef.current.play().catch(() => {});
    }
    liveCallRef.current = true;
    setLiveCallActive(true);
    await startListeningTurn();
  };

  useEffect(() => {
    return () => {
      liveCallRef.current = false;
      interruptAudio();
      stopAllStreams();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendText = async (overrideText?: string) => {
    const clean = (overrideText ?? textInput).trim();
    if (!clean) return;
    if (!user) {
      try {
        await demoLogin("retail");
      } catch {
        setError("Connecting to NEXORA backend — please try again in a moment.");
        return;
      }
    }
    setTextInput("");
    if (!checkGuestLimit()) return;
    setOrbState("thinking");
    setError(null);
    try {
      const data = await apiRequest<StudioExtractResponse>("/api/v1/studio/extract", {
        method: "POST",
        body: JSON.stringify({
          prompt: clean,
          language_code: selectedLangRef.current.code,
          has_photo: hasUploadedPhotoRef.current,
          current_form: activeDraftRef.current?.title.trim() ? activeDraftRef.current : null,
          history: chatHistoryRef.current,
        }),
      });
      handleExtractResult(data, "text");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not process message.");
      setOrbState("idle");
    }
  };

  const analyzeImage = async (file: File, previewUrl: string) => {
    if (!user) {
      try {
        await demoLogin("retail");
      } catch {
        setError("Connecting to NEXORA backend — please try again in a moment.");
        return;
      }
    }
    setAnalyzingImage(true);
    hasUploadedPhotoRef.current = true;
    setError(null);
    const question = (pendingPhotoQuestionRef.current || textInput).trim();
    setTextInput("");
    setOrbState("thinking");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("question", question);
      form.append("language_code", selectedLangRef.current.code === "unknown" ? "en-IN" : selectedLangRef.current.code);
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/studio/analyze-image`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        body: form,
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(errBody?.error?.message || `Photo scan failed (${res.status})`);
      }
      const out = (await res.json()) as StudioImageAnalyzeOut;
      setCameraOpen(false);
      pendingPhotoQuestionRef.current = "";
      setPendingPhotoQuestion("");

      const prodScan: ScannedProductDraft | undefined =
        out.kind === "product" && out.product
          ? {
              model: out.model,
              ...out.product,
              latency_ms: out.latency_ms,
            }
          : undefined;

      pushTurn(
        {
          text: question || "Uploaded photo",
          imageUrl: previewUrl,
        },
        {
          text: out.summary,
          badge:
            out.kind === "bill"
              ? "Bill scanned · gemma4"
              : out.kind === "product"
                ? "Product scanned · gemma4"
                : "Vision · gemma4",
          model: out.model,
          latencyMs: out.latency_ms,
          bill: out.kind === "bill" && out.bill ? { mode: "scanned", data: out.bill } : undefined,
          productScan: prodScan,
          scanPreviewUrl: previewUrl,
        }
      );
      streamSpokenText(out.summary, selectedLangRef.current.code === "hi-IN" ? "hi-IN" : "en-IN");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read photo.");
      hasUploadedPhotoRef.current = false;
      resumeCallOrIdle();
    } finally {
      setAnalyzingImage(false);
    }
  };

  const commitInlineAction = async (msgId: string, draft: InlineActionDraft) => {
    setSavingDraftId(msgId);
    setError(null);
    try {
      const res = await apiRequest<StudioCaptureResponse>("/api/v1/studio/commit", {
        method: "POST",
        body: JSON.stringify({
          title: draft.title,
          task_type: draft.task_type,
          due_label: draft.due_label,
          priority: draft.priority,
          contact_hint: draft.contact_hint || null,
          email_to: draft.email_to || null,
          email_subject: draft.email_subject || null,
          email_body: draft.email_body || null,
          source: draft.source,
          language_code: draft.language_code,
          raw_prompt: draft.raw_prompt,
          provider_mode: draft.provider_mode,
          model_id: draft.model_id,
          latency_ms: draft.latency_ms,
          speak_confirmation: speakBackRef.current,
        }),
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.actionDraft
            ? { ...m, actionDraft: { ...m.actionDraft, saved: true } }
            : m
        )
      );
      if (activeDraftRef.current?.id === draft.id) {
        setActiveDraft(null);
      }
      if (res.audio_base64 && res.mime_type && audioOutRef.current) {
        setOrbState("speaking");
        audioOutRef.current.src = `data:${res.mime_type};base64,${res.audio_base64}`;
        audioOutRef.current.onended = () => resumeCallOrIdle();
        void audioOutRef.current.play().catch(() => resumeCallOrIdle());
      }
      await loadTasks();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save action.");
    } finally {
      setSavingDraftId(null);
    }
  };

  const updateInlineDraft = (msgId: string, patch: Partial<InlineActionDraft>) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.actionDraft) return m;
        const next = { ...m.actionDraft, ...patch };
        if (activeDraftRef.current?.id === next.id) {
          setActiveDraft(next);
        }
        return { ...m, actionDraft: next };
      })
    );
  };

  const uploadKnowledgeFile = async (file: File) => {
    if (!user) {
      try {
        await demoLogin("retail");
      } catch {
        setError("Connecting to NEXORA backend — please try again.");
        return;
      }
    }
    setAnalyzingImage(true);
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
        throw new Error(err?.error?.message || `File upload failed (${res.status})`);
      }
      const doc = (await res.json()) as {
        doc_code: string;
        title: string;
        section_count: number;
        embedding_model: string;
      };
      const reply = `Indexed '${doc.title}' (${doc.doc_code}, ${doc.section_count} sections) into Knowledge Base! Ask me anything from it now.`;
      pushTurn(
        { text: `Uploaded file: ${file.name}` },
        { text: reply, badge: `Knowledge · ${doc.embedding_model}` }
      );
      streamSpokenText(reply, "en-IN");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload file.");
    } finally {
      setAnalyzingImage(false);
    }
  };

  const markDone = async (id: string) => {
    try {
      await apiRequest(`/api/v1/studio/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "done" }),
      });
      await loadTasks();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed.");
    }
  };

  return (
    <div
      className="flex h-[100dvh] flex-col overflow-hidden bg-[#FBF7F4] text-[#1D1614]"
      style={{ fontFamily: "var(--font-pt-sans), var(--font-devanagari), sans-serif" }}
    >
      <audio ref={audioOutRef} className="hidden" />

      {/* Minimal ChatGPT/Claude-style Header — identical on mobile & desktop */}
      <header className="shrink-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-[#E9DCD5] bg-[#FBF7F4]/95 px-3 backdrop-blur-md sm:px-6">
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
              const found = LANGUAGES.find((l) => l.label === e.target.value);
              if (found) setSelectedLang(found);
            }}
            className="rounded-full border border-[#DEC0B8] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#57423C] outline-none"
          >
            {LANGUAGES.map((l) => (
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
            {speakBack ? <Volume2 className="h-3.5 w-3.5 text-[#0E7C90]" /> : <VolumeX className="h-3.5 w-3.5" />}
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
              title="Free guest explore limit — sign in for full access"
            >
              {Math.max(0, FREE_GUEST_TURNS - guestTurnsUsed)} free left · Sign in
            </button>
          )}
          <Link
            href="/store/kaveri-retail-demo"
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

      {/* Main Centered Conversation Stream (Same clean UX on Phone & Desktop!) */}
      <main className="flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-6">
          {error && (
            <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6]/70 px-3.5 py-2 text-xs font-medium text-[#93000A]">
              {error}
            </div>
          )}

          {messages.length === 0 ? (
            <div className="flex min-h-[62vh] flex-col items-center justify-center gap-5 text-center">
              <VoiceOrb
                state={orbState}
                level={audioLevel}
                heardSpeech={heardSpeech}
                onClick={() => void handleOrbClick()}
              />
              <div className="space-y-1.5">
                <h1
                  className="text-2xl font-extrabold tracking-tight text-[#141110] sm:text-3xl"
                  style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
                >
                  NEXORA — How can we help you?
                </h1>
                <p className="mx-auto max-w-md text-xs text-[#6F5A53] sm:text-sm">
                  Speak, snap, or video-call in 11 languages — build stores, scan bills, draft
                  emails, search live web, or manage tasks.
                </p>
              </div>
              <div className="grid w-full max-w-xl gap-2 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => void sendText(s.prompt)}
                    className="rounded-2xl border border-[#DEC0B8] bg-white px-4 py-3 text-left transition hover:border-[#D94E2A]/60 hover:bg-[#FFFBF9]"
                  >
                    <p className="text-[11px] font-bold text-[#D94E2A]">{s.label}</p>
                    <p className="mt-0.5 text-xs font-medium text-[#241916]">&ldquo;{s.prompt}&rdquo;</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] ${
                      msg.role === "user"
                        ? "rounded-br-sm bg-[#FFE6DC] text-[#1D1614]"
                        : "rounded-bl-sm border border-[#DEC0B8] bg-white text-[#1D1614] shadow-xs"
                    }`}
                  >
                    {msg.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={msg.imageUrl}
                        alt="Uploaded photo"
                        className="mb-2 max-h-48 rounded-xl border border-[#DEC0B8] object-cover"
                      />
                    )}
                    {msg.role === "assistant" && (msg.badge || msg.latencyMs) && (
                      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                        {msg.badge && (
                          <span className="rounded-full bg-[#FFF1ED] px-2 py-0.5 text-[#973311]">
                            {msg.badge}
                          </span>
                        )}
                        {msg.latencyMs ? (
                          <span
                            className="text-[#8B716A]"
                            style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                          >
                            {msg.latencyMs} ms
                          </span>
                        ) : null}
                      </div>
                    )}
                    <p>{msg.text}</p>
                    {msg.sourceUrl && (
                      <a
                        href={msg.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7C90] hover:underline"
                      >
                        Source: {msg.sourceLabel || "Live web"} <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  {/* Quick re-open button if user closed the half-screen camera */}
                  {msg.needsPhoto && (
                    <button
                      type="button"
                      onClick={() => {
                        setCameraPurpose(msg.photoPurpose || "general");
                        setCameraOpen(true);
                      }}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#C2411F]"
                    >
                      <Camera className="h-3.5 w-3.5" /> Open Camera / Upload
                    </button>
                  )}

                  {/* Inline Artifact: Editable Action / Gmail Draft Card */}
                  {msg.actionDraft && (
                    <div className="mt-2 w-full max-w-md space-y-2 rounded-2xl border border-[#DEC0B8] bg-[#FFFBF9] p-3.5 text-xs shadow-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#241916]">
                          {msg.actionDraft.task_type === "gmail_draft" ? (
                            <Mail className="h-3.5 w-3.5 text-[#9A5B13]" />
                          ) : msg.actionDraft.task_type === "follow_up" ? (
                            <UserCheck className="h-3.5 w-3.5 text-[#0E7C90]" />
                          ) : msg.actionDraft.task_type === "reminder" ? (
                            <CalendarClock className="h-3.5 w-3.5 text-[#D94E2A]" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#1E9E5A]" />
                          )}
                          {msg.actionDraft.task_type.replace("_", " ")}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            msg.actionDraft.saved
                              ? "bg-[#DDF3E4] text-[#0F472A]"
                              : msg.actionDraft.task_type === "gmail_draft"
                                ? "bg-[#FDEBD0] text-[#6B3D08]"
                                : "bg-[#FFF1ED] text-[#973311]"
                          }`}
                        >
                          {msg.actionDraft.saved
                            ? "Saved"
                            : msg.actionDraft.task_type === "gmail_draft"
                              ? "Awaiting approval"
                              : "Ready"}
                        </span>
                      </div>

                      <input
                        value={msg.actionDraft.title}
                        disabled={msg.actionDraft.saved}
                        onChange={(e) => updateInlineDraft(msg.id, { title: e.target.value })}
                        className="w-full rounded-lg border border-[#DEC0B8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#241916] focus:border-[#973311] focus:outline-none disabled:opacity-70"
                      />
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <input
                          value={msg.actionDraft.due_label}
                          disabled={msg.actionDraft.saved}
                          onChange={(e) => updateInlineDraft(msg.id, { due_label: e.target.value })}
                          placeholder="When"
                          className="rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px]"
                        />
                        <select
                          value={msg.actionDraft.priority}
                          disabled={msg.actionDraft.saved}
                          onChange={(e) =>
                            updateInlineDraft(msg.id, { priority: e.target.value as Priority })
                          }
                          className="rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px]"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                        </select>
                        <input
                          value={msg.actionDraft.contact_hint}
                          disabled={msg.actionDraft.saved}
                          onChange={(e) =>
                            updateInlineDraft(msg.id, { contact_hint: e.target.value })
                          }
                          placeholder="Person"
                          className="col-span-2 rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] sm:col-span-1"
                        />
                      </div>

                      {msg.actionDraft.task_type === "gmail_draft" && (
                        <div className="space-y-1.5 border-t border-dashed border-[#DEC0B8] pt-2">
                          <input
                            value={msg.actionDraft.email_to}
                            disabled={msg.actionDraft.saved}
                            onChange={(e) => updateInlineDraft(msg.id, { email_to: e.target.value })}
                            placeholder="To: recipient@company.com"
                            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px]"
                          />
                          <input
                            value={msg.actionDraft.email_subject}
                            disabled={msg.actionDraft.saved}
                            onChange={(e) =>
                              updateInlineDraft(msg.id, { email_subject: e.target.value })
                            }
                            placeholder="Subject"
                            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] font-medium"
                          />
                          <textarea
                            rows={2}
                            value={msg.actionDraft.email_body}
                            disabled={msg.actionDraft.saved}
                            onChange={(e) =>
                              updateInlineDraft(msg.id, { email_body: e.target.value })
                            }
                            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px]"
                          />
                        </div>
                      )}

                      {!msg.actionDraft.saved && (
                        <button
                          type="button"
                          onClick={() => void commitInlineAction(msg.id, msg.actionDraft!)}
                          disabled={savingDraftId === msg.id}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#241916] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#3B2E2B] disabled:opacity-40"
                        >
                          {savingDraftId === msg.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3 w-3" />
                          )}
                          {msg.actionDraft.task_type === "gmail_draft"
                            ? "Queue Draft for Approval"
                            : "Confirm & Save"}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Inline Artifact: Smart App / WhatsApp / Drive Launcher Card */}
                  {msg.openAction && (
                    <div className="mt-2 w-full max-w-sm space-y-2 rounded-2xl border border-[#DEC0B8] bg-[#FFFBF9] p-3.5 text-xs shadow-xs">
                      {msg.openAction.prefilled_text && (
                        <p className="rounded-lg border border-[#F0DCD6] bg-white px-2.5 py-1.5 text-[11px] text-[#241916]">
                          &ldquo;{msg.openAction.prefilled_text}&rdquo;
                        </p>
                      )}
                      {msg.openAction.target === "internal" ? (
                        <Link
                          href={msg.openAction.url}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#241916] px-4 py-2 text-xs font-bold text-white hover:bg-[#3B2E2B]"
                        >
                          {msg.openAction.label} <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      ) : (
                        <a
                          href={msg.openAction.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#1E9E5A] px-4 py-2 text-xs font-bold text-white hover:bg-[#178249]"
                        >
                          {msg.openAction.label} <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {msg.openAction.note && (
                        <p className="text-[10px] text-[#6F5A53]">{msg.openAction.note}</p>
                      )}
                    </div>
                  )}

                  {/* Inline Artifact: Live glm5.3 Storefront Preview */}
                  {msg.storeArtifact && (
                    <StudioStoreArtifact
                      config={msg.storeArtifact.config}
                      storefrontPath={msg.storeArtifact.storefrontPath}
                    />
                  )}

                  {/* Inline Artifact: Party Khata Ledger Confirmation */}
                  {msg.khataSaved && (
                    <Link
                      href="/vyapar"
                      className="mt-2 inline-flex items-center gap-2 rounded-full border border-[#1B6E43]/30 bg-[#DDF3E4] px-3.5 py-1 text-[11px] font-bold text-[#0F472A]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ledger: {msg.khataSaved.party_name} · ₹{msg.khataSaved.amount_inr} (
                      {msg.khataSaved.entry_type.replace("_", " ")}) → Admin Access
                    </Link>
                  )}

                  {/* Inline Artifact: Bill Rates (Vision) or Voice Bill Builder */}
                  {msg.bill && (
                    <StudioBillCard
                      mode={msg.bill.mode}
                      data={msg.bill.data}
                      onSaved={(invNo, totalInr) => {
                        const txt = `Saved draft invoice ${invNo} for ₹${totalInr.toFixed(2)}.`;
                        streamSpokenText(txt, "en-IN");
                      }}
                    />
                  )}

                  {/* Inline Artifact: Product Packet Vision Card */}
                  {msg.productScan && (
                    <StudioProductScanCard
                      scan={msg.productScan}
                      previewUrl={msg.scanPreviewUrl}
                      shopSlug={activeWorkspace?.workspace_slug || "kaveri-retail-demo"}
                      onSaved={(savedName, sku) => {
                        streamSpokenText(
                          `Saved ${savedName} (${sku}) to Products and your live shop!`,
                          "en-IN"
                        );
                      }}
                    />
                  )}
                </div>
              ))}

              {(orbState === "thinking" || analyzingImage) && (
                <div className="flex items-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#DEC0B8] bg-white px-4 py-2.5 text-xs text-[#57423C]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E2A]" />
                    {analyzingImage ? "Reading photo with Sarvam gemma4…" : "Thinking…"}
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* Floating Bottom Composer Dock — same clean dock on Mobile & Desktop */}
      <div className="shrink-0 bg-[#FBF7F4]/95 px-3 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-6">
        <div className="mx-auto max-w-3xl space-y-2">
          {liveCallActive && (
            <div className="flex items-center gap-3 rounded-full border border-[#DEC0B8] bg-[#FFF1ED] px-3.5 py-1.5">
              <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white">
                <div
                  className={`h-full transition-all duration-75 ${
                    audioLevel > micThreshold ? "bg-[#D94E2A]" : "bg-[#DEC0B8]"
                  }`}
                  style={{ width: `${Math.round(audioLevel * 100)}%` }}
                />
                <span
                  className="absolute top-0 h-full w-0.5 bg-[#241916]/60"
                  style={{ left: `${Math.round(micThreshold * 100)}%` }}
                />
              </div>
              <span className="shrink-0 text-[10px] font-bold text-[#57423C]">
                {orbState === "speaking" ? "Speaking — talk to interrupt" : heardSpeech ? "Hearing…" : "Live call"}
              </span>
              <button
                type="button"
                onClick={endLiveCall}
                className="shrink-0 rounded-full bg-[#FFDAD6] px-3 py-0.5 text-[10px] font-bold text-[#93000A]"
              >
                End
              </button>
            </div>
          )}

          <div className="relative">
            <input
              ref={imgUploadRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (!picked) return;
                void analyzeImage(picked, URL.createObjectURL(picked));
              }}
            />
            <input
              ref={docUploadRef}
              type="file"
              accept=".txt,.md,.markdown,.csv"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (!picked) return;
                void uploadKnowledgeFile(picked);
              }}
            />

            {attachMenuOpen && (
              <div className="absolute bottom-14 left-0 z-30 w-64 space-y-1 rounded-2xl border border-[#DEC0B8] bg-white p-2 text-xs shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    imgUploadRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-[#241916] hover:bg-[#FFF1ED]"
                >
                  <ImagePlus className="h-4 w-4 text-[#D94E2A]" />
                  <span>Upload photo / bill / packet</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    docUploadRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-[#241916] hover:bg-[#FFF1ED]"
                >
                  <FileUp className="h-4 w-4 text-[#0E7C90]" />
                  <span>Upload file (.txt, .md, .csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setCameraPurpose("general");
                    setCameraOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-[#241916] hover:bg-[#FFF1ED]"
                >
                  <Camera className="h-4 w-4 text-[#9A5B13]" />
                  <span>Open half-screen camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    endLiveCall();
                    setCameraOpen(false);
                    if (audioOutRef.current) {
                      audioOutRef.current.volume = 1.0;
                      audioOutRef.current.muted = false;
                      audioOutRef.current.src =
                        "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
                      void audioOutRef.current.play().catch(() => {});
                    }
                    setVideoCallOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-[#241916] hover:bg-[#E1F3FF]"
                >
                  <Video className="h-4 w-4 text-[#0E7C90]" />
                  <span>Start Live Video Call</span>
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendText();
              }}
              className="flex items-center gap-2 rounded-full border border-[#DEC0B8] bg-white px-2.5 py-1.5 shadow-[0_10px_28px_-14px_rgba(29,22,20,0.22)]"
            >
              <button
                type="button"
                onClick={() => setAttachMenuOpen((v) => !v)}
                aria-label="Add photo, file, or camera"
                title="Upload file, photo, scan bill, or start video call"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                  attachMenuOpen
                    ? "bg-[#241916] text-white"
                    : "bg-[#FFF1ED] text-[#D94E2A] hover:bg-[#FFE4DD]"
                }`}
              >
                <Plus className={`h-5 w-5 transition-transform ${attachMenuOpen ? "rotate-45" : ""}`} />
              </button>
            <input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Boliye ya likhiye — bill, task, photo, weather…"
              className="min-w-0 flex-1 bg-transparent px-1.5 py-2 text-sm text-[#1D1614] placeholder:text-[#8B716A] focus:outline-none"
            />
            {textInput.trim() ? (
              <button
                type="submit"
                disabled={orbState === "thinking"}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#141110] text-white transition hover:bg-[#2E2624] disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                endLiveCall();
                setCameraOpen(false);
                // Unlock audio element synchronously on this user gesture so TTS always plays!
                if (audioOutRef.current) {
                  audioOutRef.current.volume = 1.0;
                  audioOutRef.current.muted = false;
                  audioOutRef.current.src =
                    "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
                  void audioOutRef.current.play().catch(() => {});
                }
                setVideoCallOpen(true);
              }}
              aria-label="Start live video call"
              title="Live Video Call (Gemini Live-style with Sarvam gemma4)"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E1F3FF] text-[#0E7C90] transition hover:bg-[#CBEBFF] active:scale-95"
            >
              <Video className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleOrbClick()}
              aria-label={liveCallActive ? "Stop or interrupt voice" : "Start live voice call"}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 ${
                orbState === "speaking"
                  ? "bg-[#0E7C90]"
                  : orbState === "listening"
                    ? "bg-[#D94E2A] ring-4 ring-[#D94E2A]/25"
                    : "bg-[#D94E2A] hover:bg-[#C2411F]"
              }`}
            >
              {orbState === "listening" ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : orbState === "speaking" ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
            </form>
          </div>

          <p
            className="text-center text-[10px] text-[#8B716A]"
            style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
          >
            Saaras v4 · Bulbul v4-flash · sarvam-105b · gemma4 Vision · Live Web
          </p>
        </div>
      </div>

      {/* Gemini Live-style Full-Screen Video Call (Saaras v4 + gemma4 Vision + Bulbul v4-flash) */}
      <LiveVideoCallModal
        open={videoCallOpen}
        languageCode={selectedLang.code}
        history={chatHistoryRef.current}
        audioElementRef={audioOutRef}
        onClose={() => setVideoCallOpen(false)}
        onTurnResult={(res: LiveVideoTurnResult) => {
          const prodScan: ScannedProductDraft | undefined =
            res.kind === "product" && res.product
              ? { ...res.product, model: res.model, latency_ms: res.latency_ms }
              : undefined;
          pushTurn(
            { text: res.transcript, imageUrl: res.frameUrl },
            {
              text: res.summary,
              badge:
                res.kind === "bill"
                  ? "Live Video · Bill"
                  : res.kind === "product"
                    ? "Live Video · Product"
                    : "Live Video · gemma4",
              model: res.model,
              latencyMs: res.latency_ms,
              bill: res.kind === "bill" && res.bill ? { mode: "scanned", data: res.bill } : undefined,
              productScan: prodScan,
              scanPreviewUrl: res.frameUrl,
            }
          );
        }}
      />

      {/* Non-blocking Half-Screen Camera & Upload Sheet */}
      <HalfScreenCameraSheet
        open={cameraOpen}
        purpose={cameraPurpose}
        pendingQuestion={pendingPhotoQuestion}
        analyzing={analyzingImage}
        onClose={() => {
          setCameraOpen(false);
          pendingPhotoQuestionRef.current = "";
          setPendingPhotoQuestion("");
        }}
        onImageSelected={(file, url) => void analyzeImage(file, url)}
      />

      {/* Slide-over Tasks Drawer (keeps main screen spotless like ChatGPT/Claude!) */}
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
                  No actions saved yet — speak or type one in the chat!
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
        draftTitle={activeDraft?.title || ""}
        draftDue={activeDraft?.due_label || "Today"}
        draftPriority={activeDraft?.priority || "medium"}
        draftContact={activeDraft?.contact_hint || ""}
        isDemoUser={Boolean(activeWorkspace?.is_demo)}
      />
    </div>
  );
}
