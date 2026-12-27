"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Download,
  EyeOff,
  Globe,
  Pause,
  Play,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
} from "lucide-react";

const SCENES = [
  { id: 0, label: "Video Hook", start: 0.0, end: 0.24 },
  { id: 1, label: "Bill Ink", start: 0.24, end: 0.48 },
  { id: 2, label: "Live Store", start: 0.48, end: 0.69 },
  { id: 3, label: "All-in-One", start: 0.69, end: 0.85 },
  { id: 4, label: "NEXORA", start: 0.85, end: 1.0 },
];

const SWATCHES = [
  { primary: "#1E6F5C", bg: "#EFF8F4" },
  { primary: "#D94E2A", bg: "#FFF4EF" },
  { primary: "#0E7C90", bg: "#EEF8FB" },
];

export default function NexoraLaunchReelPage() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(16);
  const [recordMode, setRecordMode] = useState(false);
  const [aspect, setAspect] = useState<"16:9" | "9:16">("16:9");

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

  const scene =
    SCENES.find((s) => progress >= s.start && progress < s.end) ?? SCENES[SCENES.length - 1];
  const sceneIdx = scene.id;
  const localP = Math.min(1, Math.max(0, (progress - scene.start) / (scene.end - scene.start)));

  const strokeDraw = sceneIdx === 1 ? Math.max(0, 1 - Math.min(1, localP * 1.8)) : 1;
  const rollingTotal = sceneIdx === 1 ? Math.round(330 * Math.min(1, localP * 2.0)) : 330;
  const sw = sceneIdx === 2 ? SWATCHES[Math.min(2, Math.floor(localP * 2.7))] : SWATCHES[0];

  const isDark = sceneIdx === 0 || sceneIdx === 1 || sceneIdx === 4;
  const isVertical = aspect === "9:16";

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-[#090A0E] p-3 text-white sm:p-6"
      style={{ fontFamily: "var(--font-pt-sans), var(--font-devanagari), sans-serif" }}
    >
      <style>{`
        @keyframes nxFloatBot {
          0%, 100% { transform: translateY(0px) rotate(-1deg); }
          50% { transform: translateY(-7px) rotate(1deg); }
        }
        @keyframes nxBarPulse {
          0%, 100% { transform: scaleY(0.32); }
          50% { transform: scaleY(1); }
        }
        .nx-bot-bob { animation: nxFloatBot 3.2s ease-in-out infinite; }
      `}</style>

      <audio
        ref={audioRef}
        src="/nexora-launch-vo.mp3?v=ishita"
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

      {!recordMode && (
        <div className="mb-3 flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-2 text-xs">
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Studio
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-full bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setAspect("16:9")}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                  !isVertical ? "bg-white text-[#141110]" : "text-white/70"
                }`}
              >
                <RectangleHorizontal className="h-3.5 w-3.5" /> 16:9
              </button>
              <button
                type="button"
                onClick={() => setAspect("9:16")}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                  isVertical ? "bg-white text-[#141110]" : "text-white/70"
                }`}
              >
                <RectangleVertical className="h-3.5 w-3.5" /> 9:16
              </button>
            </div>
            <a
              href="/nexora-launch-vo.mp3?v=ishita"
              download="nexora-ishita-voiceover.mp3"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" /> MP3 (Ishita)
            </a>
            <button
              type="button"
              onClick={() => setRecordMode(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-3.5 py-1.5 font-bold text-white"
            >
              <EyeOff className="h-3.5 w-3.5" /> Record Mode
            </button>
          </div>
        </div>
      )}

      {/* MINIMAL, ULTRA-BOLD STAGE */}
      <div
        onClick={() => {
          if (recordMode) setRecordMode(false);
        }}
        className={`relative overflow-hidden rounded-[2rem] border border-white/15 shadow-[0_48px_120px_-30px_rgba(0,0,0,0.9)] transition-colors duration-500 ${
          isVertical ? "aspect-[9/16] w-full max-w-[390px]" : "aspect-video w-full max-w-[1080px]"
        } ${isDark ? "bg-[#0D1117] text-white" : "bg-[#FAF4EE] text-[#141110]"}`}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? "radial-gradient(circle at 50% 44%, rgba(14,124,144,0.28), transparent 64%)"
              : "radial-gradient(circle at 50% 44%, rgba(245,166,35,0.22), transparent 64%)",
          }}
        />

        {/* Subtle brand dot */}
        <div className="absolute left-5 top-5 z-20 flex items-center gap-2 text-xs font-extrabold opacity-90">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#1E9E5A]" />
          <span style={{ fontFamily: "var(--font-bricolage), sans-serif" }}>NEXORA</span>
        </div>

        {/* SCENE 0: STRAIGHT INTO VIDEO CALL HOOK */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-5 px-8 text-center transition-all duration-400 ${
            sceneIdx === 0 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E7C90]/35 px-3.5 py-1 text-[11px] font-bold text-sky-200">
            <Camera className="h-3.5 w-3.5" /> With Sarvam AI
          </span>
          <h1
            className={`font-extrabold leading-[0.98] tracking-[-0.045em] ${
              isVertical ? "text-5xl" : "text-[clamp(40px,6.4vw,82px)]"
            }`}
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Solve it on a
            <br />
            <span className="text-[#F5A623]">live video call.</span>
          </h1>
          <div className="flex h-7 items-center gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <span
                key={i}
                className="h-full w-1.5 rounded-full bg-[#F5A623]"
                style={{ animation: `nxBarPulse 0.72s ease-in-out ${i * 0.08}s infinite` }}
              />
            ))}
          </div>
        </div>

        {/* SCENE 1: TACTILE RECEIPT + SVG RED CIRCLE */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-6 px-7 text-center transition-all duration-400 ${
            sceneIdx === 1 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"
          }`}
        >
          <div className="relative w-full max-w-[300px] -rotate-2 rounded-t-2xl bg-[#FAF6F0] p-5 text-[#141110] shadow-2xl">
            <div className="space-y-2.5 font-mono text-sm">
              <div className="flex justify-between">
                <span>Biscuit × 5</span>
                <span>₹50</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Oil × 2</span>
                <span className="relative px-1.5 font-extrabold text-[#D94E2A]">
                  ₹280
                  <svg
                    viewBox="0 0 90 36"
                    className="pointer-events-none absolute -inset-x-2 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+16px)]"
                    fill="none"
                  >
                    <ellipse
                      cx="45"
                      cy="18"
                      rx="40"
                      ry="13"
                      stroke="#D94E2A"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray="200"
                      strokeDashoffset={200 * strokeDraw}
                    />
                  </svg>
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-dashed border-[#C7B7AB] pt-2.5">
                <span className="font-bold">Total</span>
                <span className="text-2xl font-extrabold text-[#D94E2A]">₹{rollingTotal}</span>
              </div>
            </div>
            <div
              className="absolute inset-x-0 -bottom-2.5 h-3"
              style={{
                background: "repeating-linear-gradient(-45deg, #FAF6F0 0 6px, transparent 6px 12px)",
              }}
            />
          </div>
          <h2
            className={`font-extrabold tracking-tight ${
              isVertical ? "text-4xl" : "text-[clamp(30px,4.5vw,56px)]"
            }`}
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Point. <span className="text-[#F5A623]">Hear it.</span>
          </h2>
        </div>

        {/* SCENE 2: LIVE STORE SWATCH MORPH */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-6 px-7 text-center transition-all duration-400 ${
            sceneIdx === 2 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"
          }`}
        >
          <div
            className="w-full max-w-sm rotate-1 rounded-3xl border border-black/10 p-6 text-left shadow-2xl transition-colors duration-300"
            style={{ backgroundColor: sw.bg }}
          >
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1" style={{ color: sw.primary }}>
                <Globe className="h-3.5 w-3.5" /> Live Store
              </span>
              <span className="rounded-full px-2.5 py-0.5 text-white" style={{ backgroundColor: sw.primary }}>
                glm5.3
              </span>
            </div>
            <h3
              className="mt-3 text-2xl font-extrabold text-[#141110]"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              Your Shop, Live.
            </h3>
            <div className="mt-4 flex gap-2">
              {SWATCHES.map((x, idx) => (
                <span
                  key={x.primary}
                  className={`h-5 w-5 rounded-md transition-transform ${
                    sw.primary === x.primary ? "scale-125 ring-2 ring-[#141110]" : "opacity-50"
                  }`}
                  style={{ backgroundColor: x.primary }}
                  aria-label={`theme-${idx}`}
                />
              ))}
            </div>
          </div>
          <h2
            className={`font-extrabold tracking-tight ${
              isVertical ? "text-4xl" : "text-[clamp(30px,4.5vw,56px)]"
            }`}
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Speak once. Live store.
          </h2>
        </div>

        {/* SCENE 3: 3 BIG WORDS ONLY */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-4 px-7 text-center transition-all duration-400 ${
            sceneIdx === 3 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"
          }`}
        >
          {["Billing.", "GST.", "Knowledge Base."].map((word, idx) => (
            <h2
              key={word}
              className={`font-extrabold leading-none tracking-[-0.04em] ${
                isVertical ? "text-5xl" : "text-[clamp(36px,5.6vw,72px)]"
              } ${idx === 2 ? "text-[#D94E2A]" : "text-[#141110]"}`}
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              {word}
            </h2>
          ))}
        </div>

        {/* SCENE 4: MASCOT + CLEAN END CARD */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-5 px-7 text-center transition-all duration-400 ${
            sceneIdx === 4 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"
          }`}
        >
          <div className="nx-bot-bob h-28 w-28 overflow-hidden rounded-[2rem] border-2 border-white/25 shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/nexora-hero-bot.jpg" alt="NEXORA" className="h-full w-full object-cover" />
          </div>
          <h2
            className={`font-extrabold tracking-[-0.04em] ${
              isVertical ? "text-5xl" : "text-[clamp(38px,5.8vw,74px)]"
            }`}
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            NEXORA
          </h2>
          <div className="rounded-full bg-[#F5A623] px-6 py-2 text-xs font-extrabold text-[#141110] sm:text-sm">
            Try free today · Live on AWS
          </div>
          <p className="text-[11px] font-bold text-white/60">Voice by Sarvam Bulbul · Ishita</p>
        </div>

        {/* Progress hairline */}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-current/15">
          <div
            className="h-full bg-[#F5A623] transition-[width] duration-75"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>

      {!recordMode && (
        <div className="mt-4 flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171B24] px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-4 py-2 font-bold text-white"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Pause" : "Play (New Voice)"}
            </button>
            <button
              type="button"
              onClick={restart}
              aria-label="Restart"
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
                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                  sceneIdx === s.id ? "bg-white text-[#141110]" : "bg-white/10 text-white/70"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
