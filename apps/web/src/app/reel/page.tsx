"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
} from "lucide-react";

const ALL_SARVAM = [
  "Sarvam 105B",
  "Token Factory",
  "Sarvam Prism",
  "Saaras v4",
  "Bulbul v4-flash",
  "Dictate",
  "Mayura",
  "Document AI",
  "Voice Agents",
  "Content Studio",
  "Cowork",
];

// Scene boundaries expressed as progress ratios (0 -> 1) so animation always stays locked to real MP3 duration.
const SCENES = [
  { id: 0, label: "Hook", start: 0.0, end: 0.19 },
  { id: 1, label: "Voice → Store", start: 0.19, end: 0.42 },
  { id: 2, label: "Live Video", start: 0.42, end: 0.66 },
  { id: 3, label: "Admin + RAG", start: 0.66, end: 0.84 },
  { id: 4, label: "Proof & CTA", start: 0.84, end: 1.0 },
];

export default function NexoraLaunchReelPage() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(32);
  const [recordMode, setRecordMode] = useState(false);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const a = audioRef.current;
      if (a && a.duration > 0 && Number.isFinite(a.duration)) {
        setDuration(a.duration);
        setProgress(Math.min(1, a.currentTime / a.duration));
      }
      if (playing) raf = requestAnimationFrame(tick);
    };
    if (playing) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      if (progress >= 0.995) a.currentTime = 0;
      void a.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  const restart = () => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = 0;
    setProgress(0);
    void a.play().then(() => setPlaying(true)).catch(() => {});
  };

  const seek = (ratio: number) => {
    const a = audioRef.current;
    const clamped = Math.min(1, Math.max(0, ratio));
    setProgress(clamped);
    if (a && a.duration > 0) a.currentTime = clamped * a.duration;
  };

  const sceneIdx =
    SCENES.find((s) => progress >= s.start && progress < s.end)?.id ?? SCENES.length - 1;

  const darkScene = sceneIdx === 2 || sceneIdx === 4;

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-[#0D0E12] p-3 text-white sm:p-6"
      style={{ fontFamily: "var(--font-pt-sans), var(--font-devanagari), sans-serif" }}
    >
      <audio
        ref={audioRef}
        src="/nexora-launch-vo.mp3"
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(1);
        }}
      />

      {/* Top minimal chrome (hidden in Record Mode) */}
      {!recordMode && (
        <div className="mb-3 flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-2 text-xs">
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Studio
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/nexora-launch-vo.mp3"
              download="nexora-bulbul-voiceover.mp3"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" /> Download Bulbul MP3
            </a>
            <button
              type="button"
              onClick={() => setRecordMode(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-3.5 py-1.5 font-bold text-white hover:bg-[#C2411F]"
            >
              <EyeOff className="h-3.5 w-3.5" /> Clean Record Mode
            </button>
          </div>
        </div>
      )}

      {/* 16:9 Animated Launch Video Stage */}
      <div
        onClick={() => {
          if (recordMode) setRecordMode(false);
        }}
        className={`relative aspect-video w-full max-w-[1120px] overflow-hidden rounded-3xl border border-white/15 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.85)] transition-colors duration-700 ${
          darkScene ? "bg-[#0F1117] text-[#F8FAFC]" : "bg-[#FBF7F4] text-[#141110]"
        }`}
      >
        {/* Ambient glow */}
        <div
          className={`pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full blur-3xl transition-opacity duration-700 ${
            darkScene ? "bg-[#0E7C90]/30 opacity-100" : "bg-[#F5A623]/20 opacity-100"
          }`}
        />
        <div
          className={`pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full blur-3xl transition-opacity duration-700 ${
            darkScene ? "bg-[#D94E2A]/25 opacity-100" : "bg-[#D94E2A]/12 opacity-100"
          }`}
        />

        {/* Hairline brand mark */}
        <div className="absolute left-6 top-5 z-10 flex items-center gap-2.5 sm:left-8 sm:top-6">
          <span className="h-8 w-8 overflow-hidden rounded-xl border border-current/15 bg-[#FBF7F4]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/nexora-hero-bot.jpg" alt="NEXORA" className="h-full w-full object-cover" />
          </span>
          <span
            className="text-base font-extrabold tracking-tight sm:text-lg"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            NEXORA
          </span>
          <span className="rounded-full bg-[#D94E2A] px-2 py-0.5 text-[10px] font-bold text-white">
            Sarvam AI
          </span>
        </div>

        {/* SCENE 0: HOOK */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center px-8 text-center transition-all duration-700 ${
            sceneIdx === 0 ? "translate-y-0 opacity-100" : "-translate-y-6 pointer-events-none opacity-0"
          }`}
        >
          <div className="mb-4 flex flex-wrap justify-center gap-2 text-xs font-bold opacity-60 line-through">
            {["CRM App", "Billing App", "Website Builder", "WhatsApp Notes", "Excel Tax"].map((x) => (
              <span key={x} className="rounded-full border border-[#1D1614]/20 px-3 py-1">
                {x}
              </span>
            ))}
          </div>
          <h1
            className="text-[clamp(28px,5.2vw,68px)] font-extrabold leading-[1.02] tracking-[-0.04em]"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Say it once.
            <br />
            <span className="bg-[#F5A623] px-2 text-[#141110]">Watch it run.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm font-medium text-[#57423C] sm:text-lg">
            One voice, camera &amp; live-video OS for startups, e-commerce sellers &amp; Indian retailers.
          </p>
        </div>

        {/* SCENE 1: VOICE -> GLM5.3 STOREFRONT */}
        <div
          className={`absolute inset-0 grid items-center gap-6 px-8 sm:grid-cols-2 sm:px-14 transition-all duration-700 ${
            sceneIdx === 1 ? "translate-y-0 opacity-100" : "translate-y-6 pointer-events-none opacity-0"
          }`}
        >
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFE6DC] px-3 py-1 text-xs font-bold text-[#973311]">
              <Mic className="h-3.5 w-3.5" /> Saaras v4 · 11 Languages
            </span>
            <h2
              className="text-[clamp(22px,3.6vw,44px)] font-extrabold leading-[1.06] tracking-tight"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              Speak once.
              <br />
              Live store published.
            </h2>
            <div className="rounded-2xl border border-[#DEC0B8] bg-white p-3.5 text-xs font-medium text-[#241916] shadow-sm sm:text-sm">
              &ldquo;Meri organic kirana store ki website bana do — sage green theme, 30-min delivery.&rdquo;
            </div>
          </div>

          <div className="rounded-3xl border border-[#1E6F5C]/30 bg-[#F3FAF7] p-5 text-[#141110] shadow-xl">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-[#1E6F5C]">
                <Globe className="h-3.5 w-3.5" /> /store/your-shop
              </span>
              <span className="rounded-full bg-[#1E6F5C] px-2.5 py-0.5 text-[10px] text-white">
                glm5.3-flash
              </span>
            </div>
            <h3
              className="mt-3 text-xl font-extrabold sm:text-2xl"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              Fresh Kirana, Jaipur&apos;s Way
            </h3>
            <p className="mt-1 text-xs text-[#3C5A4F]">30-min local delivery · Live stock synced</p>
            <div className="mt-4 flex flex-wrap gap-1.5 text-[10px] font-bold">
              <span className="rounded-full bg-white px-2.5 py-1 text-[#1E6F5C]">Organic Staples</span>
              <span className="rounded-full bg-white px-2.5 py-1 text-[#1E6F5C]">Mayura 11-Lang</span>
              <span className="rounded-full bg-[#1E6F5C] px-2.5 py-1 text-white">Order on WhatsApp</span>
            </div>
          </div>
        </div>

        {/* SCENE 2: GEMINI LIVE-STYLE VIDEO CALL */}
        <div
          className={`absolute inset-0 grid items-center gap-6 px-8 sm:grid-cols-2 sm:px-14 transition-all duration-700 ${
            sceneIdx === 2 ? "translate-y-0 opacity-100" : "translate-y-6 pointer-events-none opacity-0"
          }`}
        >
          <div className="relative overflow-hidden rounded-3xl border border-white/20 bg-[#171B24] p-5 shadow-2xl">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 text-[#1E9E5A]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E9E5A]" />
                NEXORA Live Video
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-mono">
                gemma4 Vision
              </span>
            </div>
            <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4 font-mono text-[11px] text-white/85 space-y-1.5">
              <p className="text-[#F5A623]">BILL DETECTED · VERIFIED</p>
              <div className="flex justify-between"><span>Biscuit × 5</span><span>₹10 / pc</span></div>
              <div className="flex justify-between"><span>Cooking Oil × 2</span><span>₹140 / pc</span></div>
              <div className="flex justify-between border-t border-white/15 pt-1.5 font-bold text-white">
                <span>Total (GST Incl.)</span><span>₹330</span>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-sky-300">
              <Volume2 className="h-3.5 w-3.5" /> Bulbul v4-flash speaking aloud…
            </div>
          </div>

          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E7C90]/30 px-3 py-1 text-xs font-bold text-sky-200">
              <Camera className="h-3.5 w-3.5" /> Live Camera + Voice Barge-in
            </span>
            <h2
              className="text-[clamp(22px,3.6vw,44px)] font-extrabold leading-[1.06] tracking-tight"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              Show any bill or packet.
              <br />
              Hear answers live.
            </h2>
            <p className="text-xs text-white/75 sm:text-sm">
              Reads MRP, MFD, expiry, batch &amp; supplier rates honestly — zero hallucinations.
            </p>
          </div>
        </div>

        {/* SCENE 3: ADMIN ACCESS + KNOWLEDGE BASE */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-6 px-8 sm:px-14 transition-all duration-700 ${
            sceneIdx === 3 ? "translate-y-0 opacity-100" : "translate-y-6 pointer-events-none opacity-0"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E1F3FF] px-3 py-1 text-xs font-bold text-[#005C7A]">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Admin Access + Knowledge Base RAG
          </span>
          <h2
            className="text-center text-[clamp(22px,3.8vw,46px)] font-extrabold leading-[1.06] tracking-tight"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Run the entire back office by voice.
          </h2>
          <div className="grid w-full max-w-3xl gap-3 sm:grid-cols-3">
            {[
              ["GST & CA Export", "CGST / SGST auto-split + 1-click CSV for your CA"],
              ["Party Khata", "Track customer udhaar & supplier dues in seconds"],
              ["Knowledge Base", "Upload FAQs (.md/.csv) → embeddinggemma-2 RAG"],
            ].map(([title, desc]) => (
              <div
                key={title}
                className="rounded-2xl border border-[#DEC0B8] bg-white p-4 text-left shadow-sm"
              >
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#141110]">
                  <CheckCircle2 className="h-4 w-4 text-[#1E9E5A]" /> {title}
                </p>
                <p className="mt-1 text-xs text-[#57423C]">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* SCENE 4: PROOF & CTA */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-5 px-8 text-center transition-all duration-700 ${
            sceneIdx === 4 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-3.5 py-1 text-xs font-bold text-white">
            <Sparkles className="h-3.5 w-3.5" /> #SarvamYearEndHackathon · Live on AWS
          </span>
          <h2
            className="text-[clamp(28px,5vw,60px)] font-extrabold leading-[1.04] tracking-tight"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            All 11 / 11 Sarvam AI products.
          </h2>
          <div className="flex max-w-2xl flex-wrap justify-center gap-1.5">
            {ALL_SARVAM.map((m) => (
              <span
                key={m}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold"
              >
                {m}
              </span>
            ))}
          </div>
          <div className="mt-1 rounded-full bg-[#F5A623] px-6 py-2.5 text-xs font-extrabold text-[#141110] sm:text-sm">
            Try Free: nexora-ai-workforce-business-operating-s.amplify.app/studio
          </div>
          <p className="text-[11px] font-mono text-white/60">
            32/32 backend tests · 22 Next.js routes · Zero login wall to try
          </p>
        </div>

        {/* Bottom Progress Hairline */}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-current/10">
          <div
            className="h-full bg-gradient-to-r from-[#D94E2A] to-[#F5A623] transition-[width] duration-100"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>

      {/* Player Controls (hidden in Record Mode) */}
      {!recordMode && (
        <div className="mt-4 flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171B24] px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-4 py-2 font-bold text-white hover:bg-[#C2411F]"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Pause" : "Play with Sarvam Voice"}
            </button>
            <button
              type="button"
              onClick={restart}
              aria-label="Restart reel"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <span className="ml-1 font-mono text-[11px] text-white/70">
              {(progress * duration).toFixed(1)}s / {duration.toFixed(1)}s
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => seek(s.start + 0.005)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  sceneIdx === s.id
                    ? "bg-white text-[#141110]"
                    : "bg-white/10 text-white/70 hover:bg-white/20"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {!recordMode && (
        <p className="mt-2 text-center text-[11px] text-white/50">
          Tip: Click <strong>Clean Record Mode</strong> → press <kbd className="rounded bg-white/10 px-1.5 py-0.5">Win + G</kbd> (or OBS / Screen Studio) → hit Space/Play! Click stage anytime to exit Record Mode.
        </p>
      )}
    </div>
  );
}
