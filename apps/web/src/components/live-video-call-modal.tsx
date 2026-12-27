"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  SwitchCamera,
  Volume2,
  X,
} from "lucide-react";
import { getStoredToken } from "@/lib/api";
import type { StudioBillData } from "@/components/studio-bill-card";
import type { ScannedProductDraft } from "@/components/studio-product-scan-card";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

export interface LiveVideoTurnResult {
  transcript: string;
  detected_language: string;
  kind: "bill" | "product" | "general";
  model: string;
  summary: string;
  bill?: StudioBillData | null;
  product?: ScannedProductDraft | null;
  latency_ms: number;
  frameUrl: string;
}

interface LiveVideoCallModalProps {
  open: boolean;
  languageCode: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  audioElementRef?: React.RefObject<HTMLAudioElement | null>;
  onClose: () => void;
  onTurnResult: (res: LiveVideoTurnResult) => void;
}

type CallState = "connecting" | "listening" | "thinking" | "speaking" | "error";

export function LiveVideoCallModal({
  open,
  languageCode,
  history,
  audioElementRef,
  onClose,
  onTurnResult,
}: LiveVideoCallModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const bargeRafRef = useRef<number | null>(null);
  const localAudioRef = useRef<HTMLAudioElement | null>(null);
  const getAudioEl = useCallback(
    () => audioElementRef?.current || localAudioRef.current,
    [audioElementRef]
  );
  const inFlightRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  const mutedRef = useRef(false);
  const langRef = useRef(languageCode);
  langRef.current = languageCode;
  const historyRef = useRef(history);
  historyRef.current = history;
  const onTurnResultRef = useRef(onTurnResult);
  onTurnResultRef.current = onTurnResult;

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [callState, setCallState] = useState<CallState>("connecting");
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [captionUser, setCaptionUser] = useState("");
  const [captionAi, setCaptionAi] = useState(
    "Camera live hai! Kisi bhi cheez, bill ya packet ko dikha ke bolo…"
  );
  const [lastLatency, setLastLatency] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopAudioLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (bargeRafRef.current) cancelAnimationFrame(bargeRafRef.current);
    bargeRafRef.current = null;
    if (recorderRef.current && recorderRef.current.state === "recording") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stopped recorder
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
    setLevel(0);
  }, []);

  const stopCamera = useCallback(() => {
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    const el = getAudioEl();
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
  }, [getAudioEl]);

  const captureFrameBlob = useCallback(async (): Promise<Blob | null> => {
    const v = videoRef.current;
    if (!v || v.videoWidth === 0 || v.videoHeight === 0) return null;
    const maxW = 768;
    const scale = Math.min(1, maxW / v.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  }, []);

  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const startBargeInWatch = useCallback(async () => {
    if (mutedRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
      });
      const el = getAudioEl();
      if (!openRef.current || !el || el.paused) {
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
        const cur = getAudioEl();
        if (!openRef.current || !cur || cur.paused) return;
        analyser.getByteTimeDomainData(td);
        let sq = 0;
        for (let i = 0; i < td.length; i++) {
          const val = (td[i] - 128) / 128;
          sq += val * val;
        }
        const rms = Math.min(1, Math.sqrt(sq / td.length) * 7.5);
        setLevel(rms);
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
      // Tap fallback
    }
  }, [getAudioEl, stopAudioLoop, stopPlayback]);

  const speakReply = useCallback(
    (text: string, langCode: string) => {
      const el = getAudioEl();
      if (!el || !text.trim()) {
        if (openRef.current && !mutedRef.current) void startListeningRef.current();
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
      setCallState("speaking");
      setErrorMsg(null);
      el.volume = 1.0;
      el.muted = false;
      el.src = `${API_BASE}/api/v1/voice/stream-tts?${params.toString()}`;
      el.onended = () => {
        stopAudioLoop();
        if (openRef.current && !mutedRef.current) {
          window.setTimeout(() => void startListeningRef.current(), 220);
        } else {
          setCallState("listening");
        }
      };
      el.onerror = () => {
        setErrorMsg("Voice playback error — tap screen to unmute audio.");
        stopAudioLoop();
        if (openRef.current && !mutedRef.current) void startListeningRef.current();
      };
      void el
        .play()
        .then(() => {
          window.setTimeout(() => {
            if (openRef.current && el && !el.paused) void startBargeInWatch();
          }, 250);
        })
        .catch(() => {
          setErrorMsg("Tap Replay or unmute browser tab to hear voice.");
          if (openRef.current && !mutedRef.current) void startListeningRef.current();
        });
    },
    [getAudioEl, startBargeInWatch, stopAudioLoop]
  );

  const sendFrameAndAudio = useCallback(
    async (audioBlob: Blob | null, ext = "webm") => {
      if (inFlightRef.current) return;
      const frame = await captureFrameBlob();
      if (!frame) {
        if (openRef.current && !mutedRef.current) void startListeningRef.current();
        return;
      }
      inFlightRef.current = true;
      setCallState("thinking");
      setErrorMsg(null);
      try {
        const form = new FormData();
        const emptyWav = new Blob([new Uint8Array(0)], { type: "audio/webm" });
        form.append("audio", audioBlob || emptyWav, `live.${ext}`);
        form.append("image", frame, `frame-${Date.now()}.jpg`);
        form.append("language_code", langRef.current);
        if (historyRef.current.length > 0) {
          form.append("history", JSON.stringify(historyRef.current));
        }
        const token = getStoredToken();
        const res = await fetch(`${API_BASE}/api/v1/studio/live-video-turn`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          body: form,
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          throw new Error(err?.error?.message || `Live video failed (${res.status})`);
        }
        const data = (await res.json()) as Omit<LiveVideoTurnResult, "frameUrl">;
        const frameUrl = URL.createObjectURL(frame);
        setCaptionUser(data.transcript);
        setCaptionAi(data.summary);
        setLastLatency(data.latency_ms);
        onTurnResultRef.current({ ...data, frameUrl });
        inFlightRef.current = false;
        speakReply(data.summary, data.detected_language);
      } catch (err) {
        inFlightRef.current = false;
        setErrorMsg(err instanceof Error ? err.message : "Could not analyze camera frame.");
        if (openRef.current && !mutedRef.current) {
          window.setTimeout(() => void startListeningRef.current(), 600);
        } else {
          setCallState("error");
        }
      }
    },
    [captureFrameBlob, speakReply]
  );

  const startListening = useCallback(async () => {
    if (!openRef.current || mutedRef.current) return;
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
      if (!openRef.current || mutedRef.current) {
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
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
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
        if (!openRef.current) return;
        if (!speechStarted || chunks.length === 0) {
          if (!mutedRef.current) void startListeningRef.current();
          return;
        }
        const cleanMime = actualMime.split(";", 1)[0].trim().toLowerCase() || "audio/webm";
        void sendFrameAndAudio(new Blob(chunks, { type: cleanMime }), ext);
      };

      const tick = () => {
        if (!openRef.current || mutedRef.current) return;
        analyser.getByteTimeDomainData(td);
        let sq = 0;
        for (let i = 0; i < td.length; i++) {
          const val = (td[i] - 128) / 128;
          sq += val * val;
        }
        const rms = Math.min(1, Math.sqrt(sq / td.length) * 7.5);
        setLevel(rms);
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
      setCallState("listening");
      tick();
    } catch {
      setErrorMsg("Microphone permission blocked — use Snap & Ask below.");
      setCallState("error");
    }
  }, [sendFrameAndAudio, stopAudioLoop]);
  startListeningRef.current = startListening;

  useEffect(() => {
    if (!open) {
      stopPlayback();
      stopAudioLoop();
      stopCamera();
      return;
    }

    let cancelled = false;
    const boot = async () => {
      setCallState("connecting");
      setErrorMsg(null);
      inFlightRef.current = false;
      const el = getAudioEl();
      if (el) {
        el.volume = 1.0;
        el.muted = false;
      }
      try {
        stopCamera();
        const vStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          vStream.getTracks().forEach((t) => t.stop());
          return;
        }
        videoStreamRef.current = vStream;
        if (videoRef.current) {
          videoRef.current.srcObject = vStream;
          await videoRef.current.play().catch(() => {});
        }
        if (!mutedRef.current) {
          await startListeningRef.current();
        }
      } catch {
        if (!cancelled) {
          setErrorMsg("Camera permission denied or unavailable.");
          setCallState("error");
        }
      }
    };
    void boot();

    return () => {
      cancelled = true;
      inFlightRef.current = false;
      stopPlayback();
      stopAudioLoop();
      stopCamera();
    };
    // Strictly depend on [open, facingMode] so chat updates NEVER tear down camera or TTS!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facingMode]);

  if (!open) return null;

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    if (next) {
      stopPlayback();
      stopAudioLoop();
    } else {
      void startListening();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B0D12] text-white">
      <audio ref={localAudioRef} className="hidden" />

      {/* Live Camera Viewfinder */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`absolute inset-0 h-full w-full object-cover ${
          facingMode === "user" ? "scale-x-[-1]" : ""
        }`}
      />

      {/* Soft top/bottom readability gradients */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/90 via-black/55 to-transparent" />

      {/* Top Header */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-black/45 px-3.5 py-1.5 backdrop-blur-md">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#1E9E5A]" />
          <span
            className="text-xs font-bold tracking-wide"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            NEXORA Live
          </span>
          <span className="text-[10px] text-white/70">gemma4 · Saaras · Bulbul</span>
          {lastLatency ? (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-mono">
              {lastLatency} ms
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close live video"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 backdrop-blur-md hover:bg-black/70"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Bottom Live Captions & Gemini-style Control Bar */}
      <div className="relative z-10 mt-auto space-y-4 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:mx-auto sm:w-full sm:max-w-xl sm:px-6">
        {/* Live State Pill + Waveform */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-1 text-xs font-bold backdrop-blur-md">
            {callState === "thinking" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F5A623]" />
                <span>Looking at camera…</span>
              </>
            ) : callState === "speaking" ? (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                <span>Speaking — talk to interrupt</span>
              </>
            ) : callState === "connecting" ? (
              <span>Starting live camera…</span>
            ) : muted ? (
              <span>Mic muted — tap Snap &amp; Ask</span>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-[#D94E2A]" />
                <span>Listening — point camera &amp; speak</span>
              </>
            )}
          </div>

          {!muted && callState === "listening" && (
            <div className="h-1 w-40 overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full bg-[#F5A623] transition-all duration-75"
                style={{ width: `${Math.round(level * 100)}%` }}
              />
            </div>
          )}

          {errorMsg && (
            <p className="rounded-xl bg-red-600/80 px-3 py-1 text-xs font-semibold">{errorMsg}</p>
          )}
          {captionUser && (
            <p className="max-w-md text-xs text-white/75">&ldquo;{captionUser}&rdquo;</p>
          )}
          <p className="max-w-md text-sm font-semibold leading-snug text-white drop-shadow">
            {captionAi}
          </p>
        </div>

        {/* Control Buttons */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setFacingMode((m) => (m === "environment" ? "user" : "environment"))}
            aria-label="Flip camera"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 backdrop-blur-md transition hover:bg-white/25"
          >
            <SwitchCamera className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              stopPlayback();
              stopAudioLoop();
              void sendFrameAndAudio(null);
            }}
            disabled={callState === "thinking"}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-5 text-xs font-extrabold text-[#141110] shadow-lg transition hover:bg-[#F5A623] disabled:opacity-50"
          >
            <Camera className="h-4 w-4" /> Snap &amp; Ask
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute mic" : "Mute mic"}
            className={`flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition ${
              muted ? "bg-white text-[#141110]" : "bg-white/15 hover:bg-white/25"
            }`}
          >
            {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="End live video call"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DC2626] text-white shadow-lg transition hover:bg-[#B91C1C]"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
