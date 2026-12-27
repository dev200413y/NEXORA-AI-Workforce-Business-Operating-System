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
  Loader2,
  Mail,
  Mic,
  Send,
  Sparkles,
  Square,
  UserCheck,
  Volume2,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { StudioLoginModal } from "@/components/studio-login-modal";
import {
  StudioProductScanCard,
  type ScannedProductDraft,
} from "@/components/studio-product-scan-card";
import { VoiceOrb, type OrbState } from "@/components/voice-orb";
import { apiRequest, ApiError, formatRelativeTime, getStoredToken } from "@/lib/api";
import type {
  ActionTask,
  Paginated,
  StudioCaptureResponse,
  StudioExtractResponse,
  StudioReceiptStep,
} from "@/lib/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

const LANGUAGES = [
  { code: "unknown", label: "Auto", sample: "Remind me tomorrow 10 AM to follow up with Rohan on LED quote" },
  { code: "hi-IN", label: "हिन्दी", sample: "कल सुबह 10 बजे रोहन को LED कोटेशन के लिए फॉलो-अप रिमाइंडर सेट करो" },
  { code: "en-IN", label: "English", sample: "Draft an email to rohan@deshmukh-homes.example about restock ETA" },
  { code: "en-IN", label: "Hinglish", sample: "Kal shaam 5 baje Priya ko call reminder set karo aur quote draft banao" },
  { code: "ta-IN", label: "தமிழ்", sample: "நாளை காலை 10 மணிக்கு ரோஹனுக்கு பின்தொடர்வு நினைவூட்டல் அமை" },
  { code: "te-IN", label: "తెలుగు", sample: "రేపు ఉదయం 10 గంటలకు రోహన్‌కు ఫాలో-అప్ రిమైండర్ సెట్ చేయండి" },
  { code: "mr-IN", label: "मराठी", sample: "उद्या सकाळी 10 वाजता रोहनला फॉलो-अप रिमाइंडर सेट करा" },
  { code: "bn-IN", label: "বাংলা", sample: "আগামীকাল সকাল ১০টায় রোহানকে ফলো-আপ রিমাইন্ডার সেট করো" },
  { code: "gu-IN", label: "ગુજરાતી", sample: "કાલે સવારે 10 વાગ્યે રોહનને ફોલો-અપ રિમાઇન્ડર સેટ કરો" },
  { code: "kn-IN", label: "ಕನ್ನಡ", sample: "ನಾಳೆ ಬೆಳಗ್ಗೆ 10 ಗಂಟೆಗೆ ರೋಹನ್‌ಗೆ ಫಾಲೋ-ಅಪ್ ಜ್ಞಾಪನೆ ಹೊಂದಿಸಿ" },
  { code: "ml-IN", label: "മലയാളം", sample: "നാളെ രാവിലെ 10 മണിക്ക് രോഹന് ഫോളോ-അപ്പ് റിമൈൻഡർ സജ്ജമാക്കുക" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ", sample: "ਕੱਲ੍ਹ ਸਵੇਰੇ 10 ਵਜੇ ਰੋਹਨ ਨੂੰ ਫਾਲੋ-ਅੱਪ ਰੀਮਾਈਂਡਰ ਸੈੱਟ ਕਰੋ" },
];

type TaskType = "task" | "follow_up" | "reminder" | "gmail_draft";
type Priority = "low" | "medium" | "high";

export default function NexoraStudioPage() {
  const { loading, user, activeWorkspace, demoLogin } = useAuth();
  const autoDemoAttemptedRef = useRef(false);

  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0]);
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [liveCallActive, setLiveCallActive] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micThreshold, setMicThreshold] = useState(0.22);
  const [heardSpeech, setHeardSpeech] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState<string | null>(null);
  const [textInput, setTextInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "task" | "follow_up" | "gmail_draft">("all");

  // Live Auto-Filling Smart Form state
  const [title, setTitle] = useState("");
  const [taskType, setTaskType] = useState<TaskType>("task");
  const [dueLabel, setDueLabel] = useState("Today");
  const [priority, setPriority] = useState<Priority>("medium");
  const [contactHint, setContactHint] = useState("");
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [rawPrompt, setRawPrompt] = useState("");
  const [sourceMode, setSourceMode] = useState<"voice" | "text" | "manual">("manual");
  const [providerMode, setProviderMode] = useState("live_sarvam");
  const [modelId, setModelId] = useState("sarvam-105b");
  const [latencyMs, setLatencyMs] = useState(0);
  const [detectedLang, setDetectedLang] = useState("en-IN");
  const [flashFields, setFlashFields] = useState<Record<string, boolean>>({});
  const [committing, setCommitting] = useState(false);

  // Queue + Receipt state
  const [tasks, setTasks] = useState<ActionTask[]>([]);
  const [receipt, setReceipt] = useState<StudioReceiptStep[]>([]);
  const [lastConfirmation, setLastConfirmation] = useState<string | null>(null);
  const [lastLatency, setLastLatency] = useState<number | null>(null);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [speakBack, setSpeakBack] = useState(true);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [mobileView, setMobileView] = useState<"chat" | "form" | "queue">("chat");
  const [speakingSessionTitle, setSpeakingSessionTitle] = useState<string | null>(null);
  const [hasCoworkSession, setHasCoworkSession] = useState(false);
  const [coworkMode, setCoworkMode] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{
      id: string;
      role: "user" | "assistant";
      text: string;
      badge?: string;
      latencyMs?: number;
      showFormLink?: boolean;
      needsPhoto?: boolean;
      imageUrl?: string;
      scanPreviewUrl?: string;
      scan?: ScannedProductDraft;
      sourceLabel?: string | null;
      sourceUrl?: string | null;
    }>
  >([]);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [latestScan, setLatestScan] = useState<{
    scan: ScannedProductDraft;
    previewUrl: string;
  } | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const hasScannedPhotoRef = useRef(false);
  const chatHistoryRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const coworkAgentIdRef = useRef<string | null>("01MAV0FQ5BZ4YS25QS4WKXJ7E0");
  const coworkSessionIdRef = useRef<string | null>(null);

  const sendToCowork = async (promptText: string, detectedLanguage: string, viaVoice: boolean) => {
    setOrbState("thinking");
    setError(null);
    try {
      const res = await apiRequest<{
        session_id: string;
        reply: string;
        session_title: string | null;
        model: string;
        agent_id: string;
        latency_ms: number;
        provider_mode: string;
      }>("/api/v1/cowork/message", {
        method: "POST",
        body: JSON.stringify({
          message: promptText,
          session_id: coworkSessionIdRef.current,
          agent_id: coworkAgentIdRef.current,
        }),
      });
      coworkAgentIdRef.current = res.agent_id;
      coworkSessionIdRef.current = res.session_id;
      setHasCoworkSession(true);
      if (res.session_title) {
        setSpeakingSessionTitle(res.session_title);
      }
      setProviderMode(res.provider_mode);
      setModelId(res.model);
      setLatencyMs(res.latency_ms);
      setLastLatency(res.latency_ms);
      setDetectedLang(detectedLanguage);
      setLastConfirmation(res.reply);
      setReceipt([
        {
          step: "Heard",
          status: "verified",
          detail: `${viaVoice ? "Saaras v4" : "Text"} (${detectedLanguage}): "${promptText}"`,
        },
        {
          step: "Sarvam Cowork",
          status: "verified",
          detail: `${res.model}${res.session_title ? ` · ${res.session_title}` : ""} (${res.latency_ms} ms) — session ${res.session_id.slice(-6)}.`,
        },
      ]);
      pushChatTurn(promptText, res.reply, {
        badge: res.session_title ? `Sarvam Cowork · ${res.session_title}` : "Sarvam Cowork",
        latencyMs: res.latency_ms,
        showFormLink: false,
      });
      if (viaVoice) {
        streamSpokenText(res.reply, detectedLanguage);
      } else {
        setOrbState("idle");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach Sarvam Cowork agent.");
      if (viaVoice) {
        resumeCallOrIdle();
      } else {
        setOrbState("idle");
      }
    }
  };

  const pushChatTurn = (
    userText: string,
    replyText: string,
    meta?: {
      badge?: string;
      latencyMs?: number;
      showFormLink?: boolean;
      needsPhoto?: boolean;
      imageUrl?: string;
      scan?: ScannedProductDraft;
      sourceLabel?: string | null;
      sourceUrl?: string | null;
    }
  ) => {
    chatHistoryRef.current = [
      ...chatHistoryRef.current.slice(-6),
      { role: "user", content: userText },
      { role: "assistant", content: replyText },
    ];
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const { imageUrl, ...assistantMeta } = meta || {};
    setChatMessages((prev) => [
      ...prev.slice(-30),
      { id: `u-${uid}`, role: "user", text: userText, imageUrl },
      { id: `a-${uid}`, role: "assistant", text: replyText, scanPreviewUrl: imageUrl, ...assistantMeta },
    ]);
    window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
  };

  const formStateRef = useRef({
    task_type: "task" as TaskType,
    title: "",
    due_label: "Today",
    priority: "medium" as Priority,
    contact_hint: "",
    email_to: "",
    email_subject: "",
    email_body: "",
  });
  formStateRef.current = {
    task_type: taskType,
    title,
    due_label: dueLabel,
    priority,
    contact_hint: contactHint,
    email_to: emailTo,
    email_subject: emailSubject,
    email_body: emailBody,
  };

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

  const loadTasks = useCallback(async () => {
    try {
      const res = await apiRequest<Paginated<ActionTask>>("/api/v1/studio/tasks");
      setTasks(res.items);
    } catch {
      // Unauthenticated handled below
    }
  }, []);

  useEffect(() => {
    if (!loading && !user && !autoDemoAttemptedRef.current) {
      autoDemoAttemptedRef.current = true;
      void demoLogin("retail")
        .then(() => void loadTasks())
        .catch(() => {
          // Backend may still be booting; keep the main Studio UI open without login gate.
        });
      return;
    }
    if (user) {
      void loadTasks();
    }
  }, [loading, user, activeWorkspace?.workspace_id, demoLogin, loadTasks]);

  const animateAutoFill = (data: StudioExtractResponse, src: "voice" | "text"): string[] => {
    setRawPrompt(data.transcript);
    setSourceMode(src);
    setProviderMode(data.provider_mode);
    setModelId(data.model_id);
    setLatencyMs(data.latency_ms);
    setDetectedLang(data.detected_language);
    setLastLatency(data.latency_ms);

    // Do NOT pollute the Smart Form on casual talk ("Okay sir", "Hi", "Haan")!
    if (data.is_action === false || !data.title.trim()) {
      return [];
    }

    const prev = formStateRef.current;
    const isUpdate = Boolean(data.is_update && prev.title.trim());

    const candidates: Array<[string, string, string, () => void]> = [
      ["task_type", prev.task_type, data.task_type, () => setTaskType(data.task_type)],
      ["title", prev.title, data.title, () => setTitle(data.title)],
      ["due_label", prev.due_label, data.due_label, () => setDueLabel(data.due_label)],
      ["priority", prev.priority, data.priority, () => setPriority(data.priority)],
      [
        "contact_hint",
        prev.contact_hint,
        data.contact_hint || "",
        () => setContactHint(data.contact_hint || ""),
      ],
      ["email_to", prev.email_to, data.email_to || "", () => setEmailTo(data.email_to || "")],
      [
        "email_subject",
        prev.email_subject,
        data.email_subject || "",
        () => setEmailSubject(data.email_subject || ""),
      ],
      [
        "email_body",
        prev.email_body,
        data.email_body || "",
        () => setEmailBody(data.email_body || ""),
      ],
    ];

    // On in-place edits, ONLY touch & flash fields that actually changed!
    const toApply = isUpdate
      ? candidates.filter(([, oldVal, newVal]) => oldVal !== newVal)
      : candidates;
    const changedKeys = toApply.map(([k]) => k);

    toApply.forEach(([key, , , apply], i) => {
      window.setTimeout(() => {
        apply();
        setFlashFields((p) => ({ ...p, [key]: true }));
        window.setTimeout(() => {
          setFlashFields((p) => ({ ...p, [key]: false }));
        }, 950);
      }, i * 95);
    });
    return changedKeys;
  };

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
        // Ignore already-stopped recorder.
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
        if (liveCallRef.current) {
          void startListeningTurnRef.current();
        }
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
      const monitorStartedAt = Date.now();
      const echoSamples: number[] = [];
      // Balanced echo-safe floor so normal "wait / ruko" interrupts without shouting.
      let bargeThreshold = 0.44;
      let loudStartedAt: number | null = null;
      let quietFrames = 0;

      const watch = () => {
        if (!liveCallRef.current || !audioOutRef.current || audioOutRef.current.paused) {
          return;
        }
        analyser.getByteTimeDomainData(td);
        let sumSq = 0;
        for (let i = 0; i < td.length; i++) {
          const v = (td[i] - 128) / 128;
          sumSq += v * v;
        }
        // Boost gain (7.5x) so normal indoor speaking voice registers clearly without yelling.
        const rms = Math.min(1, Math.sqrt(sumSq / td.length) * 7.5);
        setAudioLevel(rms);
        const elapsed = Date.now() - monitorStartedAt;

        // First 600ms: let echo canceller settle and measure AI speaker bleed floor.
        if (elapsed < 600) {
          echoSamples.push(rms);
          const avgEcho = echoSamples.reduce((a, b) => a + b, 0) / Math.max(1, echoSamples.length);
          bargeThreshold = Math.min(0.75, Math.max(0.42, avgEcho * 1.9 + 0.16));
          setMicThreshold(bargeThreshold);
        } else if (rms > bargeThreshold) {
          quietFrames = 0;
          if (loudStartedAt === null) {
            loudStartedAt = Date.now();
          } else if (Date.now() - loudStartedAt >= 240) {
            // Normal sustained speech (>=240ms) -> interrupt cleanly!
            interruptAudio();
            clearBargeInAndNudge();
            releaseBargeInMic();
            void startListeningTurnRef.current();
            return;
          }
        } else {
          quietFrames += 1;
          if (quietFrames >= 2) {
            loudStartedAt = null;
          }
        }
        bargeInRafRef.current = requestAnimationFrame(watch);
      };
      bargeInRafRef.current = requestAnimationFrame(watch);
    } catch {
      // Fall back to tap-to-interrupt cleanly if mic cannot reopen during playback.
    }
  };

  const playSpokenReply = (
    audioBase64: string | null | undefined,
    mimeType: string | null | undefined
  ) => {
    if (!speakBack || !audioBase64 || !mimeType || !audioOutRef.current) {
      resumeCallOrIdle();
      return;
    }
    setOrbState("speaking");
    audioOutRef.current.src = `data:${mimeType};base64,${audioBase64}`;
    audioOutRef.current.onended = () => resumeCallOrIdle();
    audioOutRef.current.onerror = () => resumeCallOrIdle();
    void audioOutRef.current
      .play()
      .then(() => {
        if (liveCallRef.current) {
          void startVoiceBargeInMonitor();
        }
      })
      .catch(() => resumeCallOrIdle());
  };

  const speakQuickNudge = async (text: string) => {
    if (!liveCallRef.current || !speakBack) return;
    try {
      const res = await apiRequest<{ audio_base64: string; mime_type: string }>(
        "/api/v1/voice/synthesize",
        {
          method: "POST",
          body: JSON.stringify({
            text,
            language_code: selectedLang.code === "hi-IN" ? "hi-IN" : "en-IN",
            speaker: "simran_enhi_customer",
            output_audio_codec: "mp3",
          }),
        }
      );
      if (liveCallRef.current) {
        setLastConfirmation(text);
        playSpokenReply(res.audio_base64, res.mime_type);
      }
    } catch {
      resumeCallOrIdle();
    }
  };

  const streamSpokenText = (text: string, langCode: string) => {
    if (!speakBack || !text.trim() || !audioOutRef.current) {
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
    const ttsLang = supported.includes(langCode) ? langCode : "en-IN";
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
        if (liveCallRef.current) {
          void startVoiceBargeInMonitor();
        }
      })
      .catch(() => resumeCallOrIdle());
  };

  const processVoiceBlob = async (blob: Blob, ext = "webm") => {
    if (!liveCallRef.current && blob.size < 1200) {
      setOrbState("idle");
      return;
    }
    setOrbState("thinking");
    setError(null);
    if (coworkMode) {
      try {
        const sttForm = new FormData();
        sttForm.append("file", blob, `studio.${ext}`);
        sttForm.append("language_code", selectedLang.code);
        sttForm.append("mode", "codemix");
        const token = getStoredToken();
        const sttRes = await fetch(`${API_BASE}/api/v1/voice/transcribe`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          body: sttForm,
        });
        if (!sttRes.ok) {
          if (sttRes.status === 422 && liveCallRef.current) {
            resumeCallOrIdle();
            return;
          }
          throw new Error(`Speech transcribe failed (${sttRes.status})`);
        }
        const sttData = (await sttRes.json()) as { transcript: string; language_code: string };
        const cleanTranscript = (sttData.transcript || "").trim();
        if (!cleanTranscript) {
          resumeCallOrIdle();
          return;
        }
        setLiveTranscript(cleanTranscript);
        setTextInput("");
        await sendToCowork(cleanTranscript, sttData.language_code || selectedLang.code, true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not process voice.");
        resumeCallOrIdle();
      }
      return;
    }
    try {
      const form = new FormData();
      form.append("file", blob, `studio.${ext}`);
      form.append("language_code", selectedLang.code);
      form.append("has_photo", hasScannedPhotoRef.current ? "true" : "false");
      if (chatHistoryRef.current.length > 0) {
        form.append("history", JSON.stringify(chatHistoryRef.current));
      }
      if (formStateRef.current.title.trim()) {
        form.append("current_form", JSON.stringify(formStateRef.current));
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
      setLiveTranscript(data.transcript);
      const changed = animateAutoFill(data, "voice");
      setTextInput(data.is_action === false ? "" : data.transcript);
      setLastConfirmation(data.spoken_confirmation);
      const stepLabel =
        data.intent === "web_lookup"
          ? "Live web lookup"
          : data.is_action === false
            ? "Replied naturally"
            : data.is_update
              ? "Updated in place"
              : "Form auto-filled";
      const stepDetail =
        data.intent === "web_lookup"
          ? `${data.source_label || "Live Web"} → ${data.model_id} (${data.latency_ms} ms) — form untouched.`
          : data.is_action === false
            ? `${data.model_id} conversational turn (${data.latency_ms} ms) — form untouched.`
            : data.is_update
              ? `${data.model_id} updated ${changed.length ? changed.join(", ") : "details"} in ${data.latency_ms} ms.`
              : `${data.model_id} filled ${data.task_type.replace("_", " ")} in ${data.latency_ms} ms.`;
      setReceipt([
        {
          step: "Heard",
          status: "verified",
          detail: `Saaras v4 (${data.detected_language}): "${data.transcript}"`,
        },
        {
          step: stepLabel,
          status: data.provider_mode === "live_sarvam" ? "verified" : "demo",
          detail: stepDetail,
        },
      ]);
      pushChatTurn(data.transcript, data.spoken_confirmation, {
        badge: data.needs_photo
          ? "Photo needed"
          : data.intent === "web_lookup"
            ? data.source_label || "Live web"
            : data.is_action === false
              ? "Reply"
              : data.is_update
                ? changed.length
                  ? `Updated: ${changed.join(", ")}`
                  : "Updated"
                : "Form filled",
        latencyMs: data.latency_ms,
        showFormLink: data.is_action !== false && !data.needs_photo,
        needsPhoto: Boolean(data.needs_photo),
        sourceLabel: data.source_label,
        sourceUrl: data.source_url,
      });
      if (data.should_prompt_login) {
        setShowLoginModal(true);
      }
      // Start streaming TTS immediately — zero waiting for full MP3 synthesis!
      streamSpokenText(data.spoken_confirmation, data.detected_language);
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

      // Pick a browser-supported audio format so Saaras v4 always receives valid headers.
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
          // Pure room silence timeout: restart cleanly without calling STT.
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

      // Adaptive room noise-floor calibration (first 380 ms) using RMS time-domain energy.
      const noiseSamples: number[] = [];
      let threshold = 0.24;
      let speechOnsetAt: number | null = null;
      let quietDipFrames = 0;

      // Proactive nudge if user stays completely silent for 10s on an active call (once).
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
              selectedLang.code === "hi-IN"
                ? "मैं सुन रही हूँ। कोई भी टास्क, रिमाइंडर या ईमेल ड्राफ्ट बोलिए।"
                : "I am still here. Tell me any task, follow-up, or email draft to prepare.";
            void speakQuickNudge(msg);
          }
        }, 10000);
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
          // Ignore sudden bumps > 0.55 during calibration so threshold never locks too high.
          if (rms < 0.55) noiseSamples.push(rms);
          const avgNoise = noiseSamples.length
            ? noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length
            : 0.05;
          threshold = Math.min(0.52, Math.max(0.20, avgNoise * 2.2 + 0.08));
          setMicThreshold(threshold);
        } else if (!speechStartedRef.current) {
          if (rms > threshold) {
            quietDipFrames = 0;
            if (speechOnsetAt === null) {
              speechOnsetAt = now;
            } else if (now - speechOnsetAt >= 110) {
              // Catches normal indoor voice cleanly without needing to shout!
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
          // Generous hysteresis so softer trailing words never clip mid-sentence.
          lastVoiceAtRef.current = now;
        }

        const silenceMs = now - lastVoiceAtRef.current;
        // Comfortable natural phone pause (1100ms) after real speech so nothing cuts off.
        if (
          recorder.state === "recording" &&
          ((speechStartedRef.current && silenceMs > 1100) || elapsed > 28000)
        ) {
          recorder.stop();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      // Flush audio chunks every 250ms for rock-solid decoding across Chrome/Safari/Android.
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
    // Barge-in while speaking -> cut audio immediately and listen for next turn!
    if (orbState === "speaking") {
      interruptAudio();
      void startListeningTurn();
      return;
    }
    // Stop current listening turn early to send right now (keeps call alive!).
    if (orbState === "listening") {
      if (recorderRef.current && recorderRef.current.state === "recording") {
        recorderRef.current.stop();
      }
      return;
    }
    // Start a hands-free continuous Live Call session with ONE click!
    // Unlock audio playback on this user gesture so async Bulbul replies never get blocked.
    if (audioOutRef.current) {
      audioOutRef.current.src =
        "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
      void audioOutRef.current.play().catch(() => {});
    }
    liveCallRef.current = true;
    setLiveCallActive(true);
    setLiveTranscript(null);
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

  const extractFromText = async (overrideText?: string) => {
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
    setTextInput(clean);
    if (coworkMode) {
      setTextInput("");
      await sendToCowork(clean, selectedLang.code === "unknown" ? "en-IN" : selectedLang.code, false);
      return;
    }
    setOrbState("thinking");
    setError(null);
    try {
      const data = await apiRequest<StudioExtractResponse>("/api/v1/studio/extract", {
        method: "POST",
        body: JSON.stringify({
          prompt: clean,
          language_code: selectedLang.code,
          has_photo: hasScannedPhotoRef.current,
          current_form: formStateRef.current.title.trim() ? formStateRef.current : null,
          history: chatHistoryRef.current,
        }),
      });
      const changed = animateAutoFill(data, "text");
      setLastConfirmation(data.spoken_confirmation);
      setReceipt([
        {
          step: "Heard",
          status: "verified",
          detail: `Text (${data.detected_language}): "${data.transcript}"`,
        },
        {
          step:
            data.intent === "web_lookup"
              ? "Live web lookup"
              : data.is_action === false
                ? "Replied naturally"
                : data.is_update
                  ? "Updated in place"
                  : "Form auto-filled",
          status: data.provider_mode === "live_sarvam" ? "verified" : "demo",
          detail:
            data.intent === "web_lookup"
              ? `${data.source_label || "Live Web"} → ${data.model_id} (${data.latency_ms} ms) — form untouched.`
              : data.is_action === false
                ? `${data.model_id} conversational turn (${data.latency_ms} ms) — form untouched.`
                : data.is_update
                  ? `${data.model_id} updated ${changed.length ? changed.join(", ") : "details"} • Ready to commit.`
                  : `${data.model_id} filled ${data.task_type.replace("_", " ")} • Ready to commit.`,
        },
      ]);
      pushChatTurn(data.transcript, data.spoken_confirmation, {
        badge: data.needs_photo
          ? "Photo needed"
          : data.intent === "web_lookup"
            ? data.source_label || "Live web"
            : data.is_action === false
              ? "Reply"
              : data.is_update
                ? changed.length
                  ? `Updated: ${changed.join(", ")}`
                  : "Updated"
                : "Form filled",
        latencyMs: data.latency_ms,
        showFormLink: data.is_action !== false && !data.needs_photo,
        needsPhoto: Boolean(data.needs_photo),
        sourceLabel: data.source_label,
        sourceUrl: data.source_url,
      });
      if (data.needs_photo) {
        streamSpokenText(data.spoken_confirmation, data.detected_language);
      }
      if (data.should_prompt_login) {
        setShowLoginModal(true);
        streamSpokenText(data.spoken_confirmation, data.detected_language);
      }
      setOrbState("idle");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not extract form fields.");
      setOrbState("idle");
    }
  };

  const commitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await apiRequest<StudioCaptureResponse>("/api/v1/studio/commit", {
        method: "POST",
        body: JSON.stringify({
          title,
          task_type: taskType,
          due_label: dueLabel,
          priority,
          contact_hint: contactHint || null,
          email_to: emailTo || null,
          email_subject: emailSubject || null,
          email_body: emailBody || null,
          source: sourceMode,
          language_code: detectedLang,
          raw_prompt: rawPrompt || title,
          provider_mode: providerMode,
          model_id: modelId,
          latency_ms: latencyMs,
          speak_confirmation: speakBack,
        }),
      });
      setReceipt(res.receipt);
      setLastConfirmation(res.confirmation);
      setLastLatency(res.latency_ms);
      setGmailConnected(res.gmail_connected);

      if (res.audio_base64 && res.mime_type && audioOutRef.current) {
        setOrbState("speaking");
        audioOutRef.current.src = `data:${res.mime_type};base64,${res.audio_base64}`;
        audioOutRef.current.onended = () => setOrbState("idle");
        void audioOutRef.current.play().catch(() => setOrbState("idle"));
      }

      setTitle("");
      setContactHint("");
      setEmailTo("");
      setEmailSubject("");
      setEmailBody("");
      setTextInput("");
      pushChatTurn(`Confirm: ${res.task.title}`, res.confirmation, {
        badge: res.task.task_type === "gmail_draft" ? "Queued draft" : "Saved to DB",
        latencyMs: res.latency_ms,
      });
      setMobileView("chat");
      await loadTasks();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save action.");
    } finally {
      setCommitting(false);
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

  const scanProductPhoto = async (file: File) => {
    if (!user) {
      try {
        await demoLogin("retail");
      } catch {
        setError("Connecting to NEXORA backend — please try again in a moment.");
        return;
      }
    }
    const previewUrl = URL.createObjectURL(file);
    setMobileView("chat");
    setScanningPhoto(true);
    setError(null);
    hasScannedPhotoRef.current = true;
    setOrbState("thinking");
    try {
      const form = new FormData();
      form.append("file", file);
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/inventory/scan-product`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        body: form,
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(errBody?.error?.message || `Photo scan failed (${res.status})`);
      }
      const scan = (await res.json()) as ScannedProductDraft;
      setLatestScan({ scan, previewUrl });
      const label = scan.name || "this product packet";
      const replyText =
        selectedLang.code === "hi-IN"
          ? `Maine ${label} padh liya hai — details screen pe hain, check karke Save to Products dabaiye.`
          : `I read ${label}. Review the extracted MRP, MFD & expiry below, then save it straight to Products.`;
      setLastConfirmation(replyText);
      pushChatTurn("Uploaded product photo", replyText, {
        badge: `gemma4 Vision`,
        latencyMs: scan.latency_ms,
        imageUrl: previewUrl,
        scan,
      });
      setReceipt([
        {
          step: "Packet read",
          status: "verified",
          detail: `Sarvam ${scan.model} extracted ${label} in ${scan.latency_ms} ms.`,
        },
        {
          step: "Human check",
          status: "demo",
          detail: "Verify MRP, MFD, expiry & qty before saving to Products DB.",
        },
      ]);
      streamSpokenText(replyText, selectedLang.code === "hi-IN" ? "hi-IN" : "en-IN");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not scan packet photo.");
      hasScannedPhotoRef.current = false;
      setOrbState("idle");
    } finally {
      setScanningPhoto(false);
    }
  };

  const fieldRing = (key: string) =>
    flashFields[key]
      ? "ring-2 ring-[#B84A27]/60 bg-[#FFECE7] transition-all duration-300"
      : "bg-white transition-all duration-300";

  const filteredTasks =
    activeTab === "all" ? tasks : tasks.filter((t) => t.task_type === activeTab);

  return (
    <div
      className="flex h-[100dvh] flex-col overflow-hidden bg-[#FBF7F4] text-[#1D1614] lg:block lg:h-auto lg:min-h-screen lg:overflow-visible"
      style={{ fontFamily: "var(--font-pt-sans), var(--font-devanagari), sans-serif" }}
    >
      <audio ref={audioOutRef} className="hidden" />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked) void scanProductPhoto(picked);
        }}
      />

      {/* Unified Brand Header matching new NEXORA showcase */}
      <header className="shrink-0 sticky top-0 z-20 flex flex-col border-b border-[#E9DCD5] bg-[#FBF7F4]/95 backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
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
                className="text-lg font-extrabold tracking-tight text-[#141110] sm:text-xl"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                NEXORA
              </span>
            </Link>
            <span className="hidden truncate text-xs text-[#6F5A53] xl:inline">
              Say it once. Watch it run.
            </span>
            {/* Mobile compact language picker */}
            <select
              aria-label="Language"
              value={selectedLang.label}
              onChange={(e) => {
                const found = LANGUAGES.find((l) => l.label === e.target.value);
                if (found) setSelectedLang(found);
              }}
              className="rounded-full border border-[#DEC0B8] bg-white px-2 py-0.5 text-[11px] font-bold text-[#57423C] outline-none lg:hidden"
            >
              {LANGUAGES.map((l) => (
                <option key={l.label} value={l.label}>
                  {l.label}
                </option>
              ))}
            </select>
            {/* Fast Voice vs Sarvam Cowork Agent toggle */}
            <div
              className="hidden items-center rounded-full border border-[#DEC0B8] bg-white p-0.5 text-[11px] sm:flex"
              title="Switch between Fast Voice form-filling and stateful Sarvam Cowork Agent"
            >
              <button
                type="button"
                onClick={() => setCoworkMode(false)}
                className={`rounded-full px-2.5 py-0.5 font-bold transition-colors ${
                  !coworkMode ? "bg-[#973311] text-white" : "text-[#57423C] hover:bg-[#FFF1ED]"
                }`}
              >
                Fast Voice
              </button>
              <button
                type="button"
                onClick={() => setCoworkMode(true)}
                className={`rounded-full px-2.5 py-0.5 font-bold transition-colors ${
                  coworkMode ? "bg-[#0E7C90] text-white" : "text-[#57423C] hover:bg-[#E1F3FF]"
                }`}
              >
                Cowork Agent
              </button>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 text-xs font-bold">
            {(
              [
                ["all", "All"],
                ["task", "Tasks"],
                ["follow_up", "Follow-ups"],
                ["gmail_draft", "Gmail Drafts"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`hidden rounded-full px-3 py-1 lg:inline-flex ${
                  activeTab === id
                    ? "bg-[#241916] text-[#FFF8F6]"
                    : "text-[#57423C] hover:bg-[#FFE9E4]"
                }`}
              >
                {label}
              </button>
            ))}
            {/* Mobile ChatGPT-style segmented view switch */}
            <div className="flex items-center rounded-full border border-[#DEC0B8] bg-white p-0.5 text-[11px] lg:hidden">
              {(
                [
                  ["chat", "Chat"],
                  ["form", "Form"],
                  ["queue", "Tasks"],
                ] as const
              ).map(([view, label]) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setMobileView(view)}
                  className={`relative rounded-full px-2.5 py-0.5 font-bold transition-colors ${
                    mobileView === view
                      ? "bg-[#241916] text-[#FFF8F6]"
                      : "text-[#57423C]"
                  }`}
                >
                  {label}
                  {view === "form" && title.trim() && mobileView !== "form" && (
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#B84A27]" />
                  )}
                </button>
              ))}
            </div>
            <Link
              href="/store/kaveri-retail-demo"
              className="hidden items-center gap-1 rounded-full border border-[#DEC0B8] bg-[#FFF1ED] px-3 py-1 text-xs text-[#973311] lg:inline-flex"
            >
              Shop <ArrowUpRight className="h-3 w-3" />
            </Link>
            <Link
              href="/overview"
              className="hidden items-center gap-1 rounded-full border border-[#DEC0B8] bg-white px-3 py-1 text-xs text-[#241916] hover:bg-[#FFF1ED] lg:inline-flex"
            >
              Workspace <ArrowUpRight className="h-3 w-3" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col overflow-y-auto px-3 py-3 sm:px-5 sm:py-6 lg:block lg:overflow-visible">
        {error && (
          <div className="mb-3 rounded-lg border border-[#BA1A1A]/30 bg-[#FFDAD6]/60 px-3 py-2 text-xs font-medium text-[#93000A]">
            {error}
          </div>
        )}

        {/* MOBILE CHATGPT-STYLE CONVERSATION & VOICE VIEW */}
        {mobileView === "chat" && (
          <section className="flex flex-1 flex-col lg:hidden">
            <div className="mb-2 flex items-center justify-between gap-2 sm:hidden">
              <div className="flex items-center rounded-full border border-[#DEC0B8] bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCoworkMode(false)}
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    !coworkMode ? "bg-[#973311] text-white" : "text-[#57423C]"
                  }`}
                >
                  Fast Voice
                </button>
                <button
                  type="button"
                  onClick={() => setCoworkMode(true)}
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    coworkMode ? "bg-[#0E7C90] text-white" : "text-[#57423C]"
                  }`}
                >
                  Cowork Agent
                </button>
              </div>
              {coworkMode && hasCoworkSession && (
                <button
                  type="button"
                  onClick={() => {
                    coworkSessionIdRef.current = null;
                    setHasCoworkSession(false);
                    setSpeakingSessionTitle(null);
                  }}
                  className="truncate rounded-full bg-[#E1F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#005C7A]"
                >
                  {speakingSessionTitle ? `${speakingSessionTitle} · New` : "New session"}
                </button>
              )}
            </div>
            {chatMessages.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-6 text-center">
                <VoiceOrb
                  state={orbState}
                  level={audioLevel}
                  heardSpeech={heardSpeech}
                  onClick={() => void handleOrbClick()}
                />
                <div className="space-y-1">
                  <p
                    className="text-xl font-bold text-[#241916]"
                    style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
                  >
                    Boliye, kya karna hai?
                  </p>
                  <p className="text-xs text-[#57423C]">
                    Say a task, edit any field live, or tap below to start.
                  </p>
                </div>
                <div className="grid w-full max-w-sm gap-2">
                  {[
                    selectedLang.sample,
                    "Make it high priority and 5 PM",
                    "Save this for later in my account",
                  ].map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => void extractFromText(promptText)}
                      className="rounded-2xl border border-[#DEC0B8] bg-white px-4 py-2.5 text-left text-xs font-medium text-[#241916] shadow-xs active:bg-[#FFF1ED]"
                    >
                      {promptText}
                    </button>
                  ))}
                  <div className="mt-1 flex justify-center gap-3 text-[11px] font-bold text-[#973311]">
                    <Link href="/store/kaveri-retail-demo" className="hover:underline">
                      Live Shop →
                    </Link>
                    <Link href="/inventory" className="hover:underline">
                      Scan Packet Photo →
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 space-y-3 pb-4">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                        msg.role === "user"
                          ? "rounded-br-md bg-[#FFE9E4] text-[#241916]"
                          : "rounded-bl-md border border-[#DEC0B8] bg-white text-[#241916] shadow-xs"
                      }`}
                    >
                      {msg.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={msg.imageUrl}
                          alt="Uploaded product packet"
                          className="mb-2 h-28 w-28 rounded-xl border border-[#DEC0B8] object-cover"
                        />
                      )}
                      {msg.role === "assistant" && (msg.badge || msg.latencyMs) && (
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold">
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
                          className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-[#0E7C90] hover:underline"
                        >
                          Source: {msg.sourceLabel || "Live web"} <ArrowUpRight className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    {msg.needsPhoto && (
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#973311] px-3.5 py-1.5 text-[11px] font-bold text-white shadow-xs"
                      >
                        <Camera className="h-3.5 w-3.5" /> Upload Product Photo
                      </button>
                    )}
                    {msg.scan && (
                      <StudioProductScanCard
                        scan={msg.scan}
                        previewUrl={msg.scanPreviewUrl}
                        shopSlug={activeWorkspace?.workspace_slug || "kaveri-retail-demo"}
                        onSaved={(savedName, sku) => {
                          const msgText = `Saved ${savedName} (${sku}) to Products DB & live shop!`;
                          setLastConfirmation(msgText);
                          streamSpokenText(msgText, "en-IN");
                        }}
                      />
                    )}
                    {msg.showFormLink && title.trim() && (
                      <button
                        type="button"
                        onClick={() => setMobileView("form")}
                        className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#DEC0B8] bg-[#FFF1ED] px-3 py-1 text-[11px] font-bold text-[#973311]"
                      >
                        Review &amp; Save Form <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
                {(orbState === "thinking" || scanningPhoto) && (
                  <div className="flex items-start">
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-[#DEC0B8] bg-white px-3.5 py-2 text-xs text-[#57423C]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#973311]" />
                      {scanningPhoto ? "Reading packet with Sarvam gemma4…" : "Got it…"}
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            )}

            {liveCallActive && (
              <div className="mt-2 flex items-center gap-3 rounded-2xl border border-[#DEC0B8] bg-[#FFF1ED] px-3 py-2">
                <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white">
                  <div
                    className={`h-full transition-all duration-75 ${
                      audioLevel > micThreshold ? "bg-[#973311]" : "bg-[#DEC0B8]"
                    }`}
                    style={{ width: `${Math.round(audioLevel * 100)}%` }}
                  />
                  <span
                    className="absolute top-0 h-full w-0.5 bg-[#241916]/60"
                    style={{ left: `${Math.round(micThreshold * 100)}%` }}
                  />
                </div>
                <span className="shrink-0 text-[10px] font-bold text-[#57423C]">
                  {orbState === "speaking" ? "Speaking" : heardSpeech ? "Hearing…" : "Live"}
                </span>
                <button
                  type="button"
                  onClick={endLiveCall}
                  className="shrink-0 rounded-full bg-[#FFDAD6] px-3 py-1 text-[10px] font-bold text-[#93000A]"
                >
                  End
                </button>
              </div>
            )}
          </section>
        )}

        <div className="grid gap-6 lg:grid-cols-[360px_1fr_340px]">
          {/* COLUMN 1: Living Audio-Reactive Voice Orb + 11 Languages (Desktop only; mobile uses Chat view above) */}
          <section
            id="studio-voice"
            className="hidden lg:flex flex-col justify-between rounded-xl border border-[#DEC0B8] bg-[#FFF1ED] p-4 sm:p-5 scroll-mt-28"
          >
            <div>
              <div className="flex items-center justify-between">
                <h2
                  className="text-lg font-semibold text-[#241916]"
                  style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
                >
                  Voice Studio
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                    coworkMode
                      ? "bg-[#E1F3FF] text-[#005C7A]"
                      : "bg-[#DDF3E4] text-[#0F472A]"
                  }`}
                  style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                >
                  {coworkMode ? "Cowork Live" : "Sarvam Live"}
                </span>
              </div>
              {coworkMode && (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-[#0E7C90]/25 bg-[#E1F3FF]/60 px-2.5 py-1.5 text-[10px] text-[#005C7A]">
                  <span className="truncate font-bold">
                    {speakingSessionTitle
                      ? `Session: ${speakingSessionTitle}`
                      : "Stateful Sarvam Cowork Agent"}
                  </span>
                  {hasCoworkSession && (
                    <button
                      type="button"
                      onClick={() => {
                        coworkSessionIdRef.current = null;
                        setHasCoworkSession(false);
                        setSpeakingSessionTitle(null);
                      }}
                      className="shrink-0 font-bold underline"
                    >
                      New
                    </button>
                  )}
                </div>
              )}

              <div className="py-5 space-y-3">
                <VoiceOrb
                  state={orbState}
                  level={audioLevel}
                  heardSpeech={heardSpeech}
                  onClick={() => void handleOrbClick()}
                />
                {liveCallActive && (
                  <div className="space-y-2">
                    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#FFE9E4]">
                      <div
                        className={`h-full transition-all duration-75 ${
                          audioLevel > micThreshold ? "bg-[#973311]" : "bg-[#DEC0B8]"
                        }`}
                        style={{ width: `${Math.round(audioLevel * 100)}%` }}
                      />
                      <span
                        className="absolute top-0 h-full w-0.5 bg-[#241916]/60"
                        style={{ left: `${Math.round(micThreshold * 100)}%` }}
                        title="Adaptive noise-floor threshold"
                      />
                    </div>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={endLiveCall}
                        className="rounded-full border border-[#BA1A1A]/30 bg-[#FFDAD6] px-4 py-1 text-[11px] font-bold text-[#93000A] hover:bg-[#FFB4AB]/50"
                      >
                        End Live Call
                      </button>
                    </div>
                  </div>
                )}
                {liveTranscript && (
                  <div className="rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 text-xs text-[#241916]">
                    <span className="font-bold text-[#973311]">Heard: </span>
                    &ldquo;{liveTranscript}&rdquo;
                  </div>
                )}
              </div>

              {/* 11-Language compact pill strip */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8B716A]">
                  Language ({selectedLang.label})
                </p>
                <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.label}
                      type="button"
                      onClick={() => setSelectedLang(lang)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        selectedLang.label === lang.label
                          ? "border-[#973311] bg-[#973311] text-white"
                          : "border-[#DEC0B8] bg-white text-[#57423C] hover:border-[#973311]/50"
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Text fallback + try sample chip */}
            <div className="mt-5 space-y-2.5 border-t border-[#DEC0B8] pt-4">
              <button
                type="button"
                onClick={() => void extractFromText(selectedLang.sample)}
                className="w-full rounded-lg border border-dashed border-[#B84A27]/40 bg-white/80 px-3 py-2 text-left text-[11px] text-[#57423C] hover:bg-white"
              >
                <span className="font-bold text-[#973311]">Try sample: </span>
                {selectedLang.sample}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void extractFromText();
                }}
                className="flex gap-2"
              >
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={scanningPhoto}
                  title="Scan product packet photo (Sarvam gemma4 Vision)"
                  className="inline-flex items-center justify-center rounded-lg border border-[#DEC0B8] bg-white px-2.5 text-[#973311] hover:bg-[#FFE9E4] disabled:opacity-40"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <input
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Or type a task, follow-up, or email..."
                  className="flex-1 rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 text-xs text-[#241916] focus:border-[#973311] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!textInput.trim() || orbState === "thinking"}
                  className="inline-flex items-center justify-center rounded-lg bg-[#241916] px-3 text-white hover:bg-[#3A2D2A] disabled:opacity-40"
                  title="Auto-fill Smart Form"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
              </form>

              <p
                className="text-center text-[10px] text-[#8B716A]"
                style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
              >
                {coworkMode
                  ? "Sarvam Cowork · Saaras v4 · Bulbul v4-flash"
                  : "Saaras v4 · Bulbul v4-flash · Sarvam-105b"}
              </p>
            </div>
          </section>

          {/* COLUMN 2: Live Auto-Filling Smart Action Form + Active Queue */}
          <section
            id="studio-form"
            className={`${
              mobileView === "chat" ? "hidden" : "block"
            } lg:block space-y-4 sm:space-y-5 scroll-mt-28`}
          >
            <form
              onSubmit={commitForm}
              className={`${
                mobileView === "queue" ? "hidden" : "block"
              } lg:block rounded-xl border border-[#DEC0B8] bg-white p-4 sm:p-5 space-y-3.5`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    className="text-lg font-semibold text-[#241916]"
                    style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
                  >
                    Smart Action Form
                  </h2>
                  <p className="text-xs text-[#57423C]">
                    Auto-fills live as you speak. Edit anything, then confirm.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[#57423C]">
                  <input
                    type="checkbox"
                    checked={speakBack}
                    onChange={(e) => setSpeakBack(e.target.checked)}
                    className="accent-[#973311]"
                  />
                  <Volume2 className="h-3.5 w-3.5 text-[#005C7A]" />
                  Voice confirm
                </label>
              </div>

              {/* Action Type Selector */}
              <div className={`grid grid-cols-2 gap-1.5 rounded-lg p-1 sm:grid-cols-4 ${fieldRing("task_type")} border border-[#DEC0B8]`}>
                {(
                  [
                    ["task", "Task", CheckCircle2],
                    ["follow_up", "Follow-up", UserCheck],
                    ["reminder", "Reminder", CalendarClock],
                    ["gmail_draft", "Gmail Draft", Mail],
                  ] as const
                ).map(([type, label, Icon]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTaskType(type)}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                      taskType === type
                        ? "bg-[#973311] text-white"
                        : "text-[#57423C] hover:bg-[#FFF1ED]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Action title (auto-fills from your voice...)"
                  className={`w-full rounded-lg border border-[#DEC0B8] px-3 py-2 text-sm font-medium text-[#241916] focus:border-[#973311] focus:outline-none ${fieldRing("title")}`}
                />
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input
                    value={dueLabel}
                    onChange={(e) => setDueLabel(e.target.value)}
                    placeholder="When (e.g. Tomorrow 10 AM)"
                    className={`rounded-lg border border-[#DEC0B8] px-3 py-1.5 text-xs text-[#241916] focus:border-[#973311] focus:outline-none ${fieldRing("due_label")}`}
                  />
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as Priority)}
                    className={`rounded-lg border border-[#DEC0B8] px-3 py-1.5 text-xs text-[#241916] focus:border-[#973311] focus:outline-none ${fieldRing("priority")}`}
                  >
                    <option value="low">Low priority</option>
                    <option value="medium">Medium priority</option>
                    <option value="high">High priority</option>
                  </select>
                  <input
                    value={contactHint}
                    onChange={(e) => setContactHint(e.target.value)}
                    placeholder="Person / company"
                    className={`rounded-lg border border-[#DEC0B8] px-3 py-1.5 text-xs text-[#241916] focus:border-[#973311] focus:outline-none ${fieldRing("contact_hint")}`}
                  />
                </div>

                {taskType === "gmail_draft" && (
                  <div className="space-y-2 rounded-lg border border-dashed border-[#9A5B13]/40 bg-[#FDEBD0]/35 p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#6B3D08]">
                        Gmail Draft Preview (Tier 3 gated — never auto-sent)
                      </span>
                      <span className="rounded-full bg-[#FDEBD0] px-2 py-0.5 text-[10px] font-bold text-[#6B3D08]">
                        Awaiting approval
                      </span>
                    </div>
                    <input
                      value={emailTo}
                      onChange={(e) => setEmailTo(e.target.value)}
                      placeholder="To: recipient@company.com"
                      className={`w-full rounded border border-[#DEC0B8] px-2.5 py-1.5 text-xs text-[#241916] ${fieldRing("email_to")}`}
                    />
                    <input
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      placeholder="Subject line"
                      className={`w-full rounded border border-[#DEC0B8] px-2.5 py-1.5 text-xs font-medium text-[#241916] ${fieldRing("email_subject")}`}
                    />
                    <textarea
                      rows={3}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      placeholder="Email body auto-written by Sarvam-105b..."
                      className={`w-full rounded border border-[#DEC0B8] px-2.5 py-1.5 text-xs text-[#241916] ${fieldRing("email_body")}`}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="flex flex-wrap items-center gap-2 text-[11px] text-[#8B716A]">
                  <span>
                    Workspace:{" "}
                    <strong className="text-[#241916]">{activeWorkspace?.workspace_name}</strong>
                  </span>
                  {activeWorkspace?.is_demo && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowLoginModal(true);
                        const invite =
                          selectedLang.code === "hi-IN"
                            ? "अगर आप चाहें कि ये सब आपके अपने डेटाबेस में सेव रहे और हम बाद में भी इस पर काम कर सकें, तो स्क्रीन पर लॉगिन पॉपअप आ गया है — साइन इन कर लीजिए।"
                            : "If you'd like to save this to your own database and continue later, a login popup is on your screen — go ahead and sign in.";
                        setLastConfirmation(invite);
                        streamSpokenText(invite, selectedLang.code === "hi-IN" ? "hi-IN" : "en-IN");
                      }}
                      className="rounded-full border border-[#DEC0B8] bg-[#FFF1ED] px-2.5 py-0.5 font-bold text-[#973311] hover:bg-[#FFE4DD]"
                    >
                      Save to my account
                    </button>
                  )}
                </span>
                <button
                  type="submit"
                  disabled={committing || !title.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#973311] px-5 py-2 text-xs font-bold text-white hover:bg-[#B84A27] disabled:opacity-40"
                >
                  {committing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {taskType === "gmail_draft" ? "Approve & Queue Draft" : "Confirm & Execute"}
                </button>
              </div>
            </form>

            {/* Today's Execution Queue */}
            <div
              className={`${
                mobileView === "form" ? "hidden" : "block"
              } lg:block rounded-xl border border-[#DEC0B8] bg-white overflow-hidden`}
            >
              <div className="flex items-center justify-between border-b border-[#DEC0B8] bg-[#FFF1ED]/60 px-4 py-2.5">
                <h3
                  className="text-sm font-semibold text-[#241916]"
                  style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
                >
                  Today&apos;s Execution Queue ({filteredTasks.length})
                </h3>
                <Link href="/approvals" className="text-[11px] font-bold text-[#973311] hover:underline">
                  Approvals →
                </Link>
              </div>
              {filteredTasks.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#8B716A]">
                  Speak into the orb or click &ldquo;Try sample&rdquo; above — your first action will appear here.
                </p>
              ) : (
                <div className="divide-y divide-[#F4DED8]">
                  {filteredTasks.slice(0, 8).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-bold ${
                              t.status === "done"
                                ? "line-through text-[#8B716A]"
                                : "text-[#241916]"
                            }`}
                          >
                            {t.title}
                          </span>
                          <span className="rounded-full bg-[#FFE9E4] px-2 py-0.5 text-[10px] font-bold text-[#7A4434]">
                            {t.task_type.replace("_", " ")}
                          </span>
                          {t.status === "awaiting_approval" && (
                            <span className="rounded-full bg-[#FDEBD0] px-2 py-0.5 text-[10px] font-bold text-[#6B3D08]">
                              Awaiting approval
                            </span>
                          )}
                        </div>
                        <p className="flex flex-wrap items-center gap-2 text-[11px] text-[#8B716A]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {t.due_label}
                          </span>
                          <span>• {t.source}</span>
                          {t.latency_ms > 0 && <span>• {t.latency_ms} ms</span>}
                          <span>• {formatRelativeTime(t.created_at)}</span>
                        </p>
                      </div>
                      {t.status !== "done" && t.status !== "awaiting_approval" && (
                        <button
                          type="button"
                          onClick={() => void markDone(t.id)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#1B6E43]/30 bg-[#DDF3E4] px-2.5 py-1 text-[10px] font-bold text-[#0F472A] hover:opacity-85"
                        >
                          <Check className="h-3 w-3" /> Done
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* COLUMN 3: Torn-Edge Printed Execution Receipt */}
          <aside
            id="studio-receipt"
            className={`${
              mobileView === "queue" ? "flex" : "hidden"
            } lg:flex flex-col gap-4 scroll-mt-28`}
          >
            <div className="relative rounded-t-xl border border-b-0 border-[#DEC0B8] bg-white p-5">
              <div className="flex items-center justify-between border-b border-dashed border-[#DEC0B8] pb-3">
                <div>
                  <p
                    className="text-xs font-bold uppercase tracking-widest text-[#973311]"
                    style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                  >
                    Execution Receipt
                  </p>
                  <p className="text-[11px] text-[#8B716A]">Live audit trail & verification</p>
                </div>
                {lastLatency !== null && (
                  <span
                    className="rounded border border-[#DEC0B8] bg-[#FFF1ED] px-2 py-0.5 text-[11px] font-semibold text-[#241916]"
                    style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                  >
                    {lastLatency} ms
                  </span>
                )}
              </div>

              {lastConfirmation && (
                <div className="mt-3 rounded-lg bg-[#DDF3E4]/65 px-3 py-2 text-xs text-[#0F472A]">
                  {lastConfirmation}
                </div>
              )}

              <div className="mt-4 space-y-3">
                {receipt.length === 0 ? (
                  <p
                    className="py-6 text-center text-xs text-[#8B716A]"
                    style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                  >
                    Receipt prints here as you speak.
                    <br />
                    Heard → Planned → Saved → Gated → Verified.
                  </p>
                ) : (
                  receipt.map((s, i) => (
                    <div
                      key={`${s.step}-${i}`}
                      className="border-l-2 border-[#973311]/40 pl-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-semibold text-[#241916]"
                          style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                        >
                          {s.step}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            s.status === "verified"
                              ? "bg-[#DDF3E4] text-[#0F472A]"
                              : s.status === "awaiting_approval"
                                ? "bg-[#FDEBD0] text-[#6B3D08]"
                                : "bg-[#E1F3FF] text-[#005C7A]"
                          }`}
                        >
                          {s.status.replace("_", " ")}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-[11px] text-[#57423C]">{s.detail}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-5 space-y-1.5 border-t border-dashed border-[#DEC0B8] pt-3 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#57423C]">Sarvam AI</span>
                  <span className="rounded-full bg-[#DDF3E4] px-2 py-0.5 text-[10px] font-bold text-[#0F472A]">
                    Live
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#57423C]">Gmail OAuth</span>
                  <span className="rounded-full bg-[#FFE9E4] px-2 py-0.5 text-[10px] font-bold text-[#7A4434]">
                    {gmailConnected ? "Connected" : "Not connected"}
                  </span>
                </div>
              </div>
            </div>
            {/* Decorative perforated bottom edge */}
            <div
              className="-mt-4 h-3 w-full border-x border-[#DEC0B8]"
              style={{
                background:
                  "repeating-linear-gradient(-45deg, #ffffff 0 6px, #FFF8F6 6px 12px)",
              }}
            />

            {latestScan && (
              <div className="hidden rounded-xl border border-[#DEC0B8] bg-white p-4 lg:block">
                <p
                  className="text-[11px] font-bold uppercase tracking-wider text-[#973311]"
                  style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                >
                  Scanned Product Draft
                </p>
                <StudioProductScanCard
                  scan={latestScan.scan}
                  previewUrl={latestScan.previewUrl}
                  shopSlug={activeWorkspace?.workspace_slug || "kaveri-retail-demo"}
                  onSaved={(savedName, sku) => {
                    const msgText = `Saved ${savedName} (${sku}) to Products DB & live shop!`;
                    setLastConfirmation(msgText);
                    streamSpokenText(msgText, "en-IN");
                  }}
                />
              </div>
            )}

            <div className="rounded-xl border border-[#DEC0B8] bg-[#FFF1ED] p-4 text-[11px] text-[#57423C] space-y-1">
              <p className="font-bold text-[#241916]">Full platform modules</p>
              <p>Need Inventory, CRM, Creator Studio, Finance Doc AI, or Approvals?</p>
              <Link
                href="/overview"
                className="inline-flex items-center gap-1 pt-1 font-bold text-[#973311] hover:underline"
              >
                Open full workspace <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </aside>
        </div>
      </main>

      {/* ChatGPT-style Mobile Floating Composer Dock */}
      <div className="shrink-0 border-t border-[#F0DCD6] bg-[#FFF8F6]/95 px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!textInput.trim()) return;
            setMobileView("chat");
            void extractFromText();
          }}
          className="flex items-center gap-2 rounded-3xl border border-[#DEC0B8] bg-white px-2.5 py-1.5 shadow-sm"
        >
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={scanningPhoto}
            aria-label="Upload or take product photo"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF1ED] text-[#973311] active:scale-95 disabled:opacity-40"
          >
            {scanningPhoto ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
          </button>
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Ask NEXORA or scan packet…"
            className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm text-[#241916] placeholder:text-[#8B716A] focus:outline-none"
          />
          {textInput.trim() ? (
            <button
              type="submit"
              disabled={orbState === "thinking"}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#241916] text-white disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setMobileView("chat");
              void handleOrbClick();
            }}
            aria-label={liveCallActive ? "Stop or interrupt voice" : "Start voice call"}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 ${
              orbState === "speaking"
                ? "bg-[#005C7A]"
                : orbState === "listening"
                  ? "bg-[#B84A27] ring-2 ring-[#B84A27]/30"
                  : "bg-[#973311]"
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
        <p
          className="mt-1 text-center text-[10px] text-[#8B716A]"
          style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
        >
          {coworkMode
            ? `${selectedLang.label} · Sarvam Cowork · Bulbul v4-flash`
            : `${selectedLang.label} · Saaras v4 · Bulbul v4-flash`}
        </p>
      </div>

      <StudioLoginModal
        open={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onAuthenticated={() => {
          void loadTasks();
          setLastConfirmation("Welcome! Your workspace is connected — your draft is right here.");
        }}
        draftTitle={title}
        draftDue={dueLabel}
        draftPriority={priority}
        draftContact={contactHint}
        isDemoUser={Boolean(activeWorkspace?.is_demo)}
      />
    </div>
  );
}
