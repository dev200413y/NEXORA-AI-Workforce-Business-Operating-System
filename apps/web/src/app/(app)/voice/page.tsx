"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Mic, Square, Volume2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, formatRelativeTime, getStoredToken } from "@/lib/api";
import type { Paginated, VoiceAskOut, VoiceInteraction } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel } from "@/components/state-panels";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

export default function VoicePage() {
  const { activeWorkspace } = useAuth();
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [languageCode, setLanguageCode] = useState("unknown");
  const [speaker, setSpeaker] = useState("simran_enhi_customer");
  const [result, setResult] = useState<VoiceAskOut | null>(null);
  const [history, setHistory] = useState<VoiceInteraction[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiRequest<Paginated<VoiceInteraction>>("/api/v1/voice/history");
      setHistory(res.items);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, activeWorkspace?.workspace_id]);

  const sendAudioBlob = async (blob: Blob) => {
    setProcessing(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", blob, "recording.webm");
      form.append("language_code", languageCode);
      form.append("tts_language_code", "auto");
      form.append("speaker", speaker);
      form.append("context_scope", "all");

      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/voice/ask`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        body: form,
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(errBody?.error?.message || `Voice request failed (${res.status})`);
      }
      const data = (await res.json()) as VoiceAskOut;
      setResult(data);
      if (data.audio_base64 && data.mime_type) {
        const url = `data:${data.mime_type};base64,${data.audio_base64}`;
        if (audioRef.current) {
          audioRef.current.src = url;
          void audioRef.current.play().catch(() => {});
        }
      }
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice pipeline failed.");
    } finally {
      setProcessing(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        void sendAudioBlob(blob);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      setError("Microphone access denied or unavailable in this browser.");
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">Voice & Calls</h1>
            <StatusBadge status="live" label="Saaras v4 + Bulbul v4-flash" />
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            Speak in Hindi, Hinglish, English, or regional Indian languages → executes real
            workspace tools → replies with spoken audio.
          </p>
        </div>
        <Link
          href="/ask"
          className="inline-flex items-center gap-1 rounded-md border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
        >
          Open Ask NEXORA
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {error && <ErrorPanel message={error} />}

      <section className="rounded-lg border bg-surface p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-ink-muted">
            Input Language:
            <select
              value={languageCode}
              onChange={(e) => setLanguageCode(e.target.value)}
              className="rounded-md border bg-canvas px-2 py-1 text-ink"
            >
              <option value="unknown">Auto-detect (Recommended)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
              <option value="en-IN">English (en-IN)</option>
              <option value="ta-IN">Tamil (ta-IN)</option>
              <option value="te-IN">Telugu (te-IN)</option>
              <option value="bn-IN">Bengali (bn-IN)</option>
              <option value="mr-IN">Marathi (mr-IN)</option>
              <option value="gu-IN">Gujarati (gu-IN)</option>
              <option value="kn-IN">Kannada (kn-IN)</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-ink-muted">
            Reply Voice:
            <select
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              className="rounded-md border bg-canvas px-2 py-1 text-ink"
            >
              <option value="simran_enhi_customer">Simran (Hinglish/EN)</option>
              <option value="ishita_enhi_companion">Ishita (Hinglish/EN)</option>
              <option value="shubh_enhi_companion">Shubh (Hinglish/EN)</option>
              <option value="ritu_hi_conversation">Ritu (Hindi)</option>
              <option value="aditya_hi_conversational">Aditya (Hindi)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-canvas p-8 text-center">
          {!recording ? (
            <button
              type="button"
              disabled={processing}
              onClick={() => void startRecording()}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-white shadow-sm hover:opacity-90 disabled:opacity-50"
              aria-label="Start recording"
            >
              {processing ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white shadow-sm hover:bg-rose-700 animate-pulse"
              aria-label="Stop recording"
            >
              <Square className="h-6 w-6" />
            </button>
          )}
          <p className="mt-3 text-sm font-medium text-ink">
            {processing
              ? "Transcribing (Saaras v4) → Running workflow → Generating voice (Bulbul v4-flash)..."
              : recording
                ? "Listening... click to stop and execute"
                : "Click mic to speak a command (e.g., “KVR-LED-12W ka stock check karo”)"}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            REST limit: ≤ 30s per recording. Telephony inbound/outbound remains disconnected until
            provider credentials are configured.
          </p>
        </div>

        <audio ref={audioRef} controls className={`w-full ${result?.audio_base64 ? "" : "hidden"}`} />

        {result && (
          <div className="rounded-md border bg-canvas p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                Latest Voice Execution ({result.detected_language})
              </span>
              <div className="flex items-center gap-2">
                <StatusBadge
                  status={result.provider_mode === "live_sarvam" ? "live" : "demo"}
                  label={result.provider_mode === "live_sarvam" ? "Live Sarvam" : "Demo fallback"}
                />
                <StatusBadge status={result.status} />
              </div>
            </div>
            <p className="text-ink-muted">
              <span className="font-medium text-ink">Transcript:</span> {result.transcript}
            </p>
            <div className="rounded border bg-surface p-3 whitespace-pre-wrap text-ink">
              {result.reply_text}
            </div>
            {result.tts_error && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">{result.tts_error}</p>
            )}
            {result.tool_results.length > 0 && (
              <p className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                <Volume2 className="h-3.5 w-3.5 text-accent" />
                {result.tool_results.length} verified tool call(s) executed.
              </p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-lg border bg-surface">
        <div className="border-b px-4 py-3 text-sm font-semibold text-ink">
          Voice History ({history.length})
        </div>
        {history.length === 0 ? (
          <div className="p-4">
            <EmptyPanel
              title="No voice interactions yet"
              description="Record a voice prompt above to populate your workspace call & command log."
            />
          </div>
        ) : (
          <div className="divide-y">
            {history.map((h) => (
              <div key={h.id} className="px-4 py-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] rounded bg-surface-muted px-1.5 py-0.5 text-ink-muted">
                      {h.direction}
                    </span>
                    <span className="text-ink-muted">{h.language_code}</span>
                    <span className="text-ink-muted">• {h.stt_model}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={h.status} />
                    <span className="text-[11px] text-ink-muted">
                      {formatRelativeTime(h.created_at)}
                    </span>
                  </div>
                </div>
                {h.transcript && <p className="text-ink font-medium">{h.transcript}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
