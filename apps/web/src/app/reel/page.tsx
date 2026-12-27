"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  EyeOff,
  Globe,
  Mic,
  MousePointer2,
  Pause,
  Play,
  RectangleHorizontal,
  RectangleVertical,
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

const SCENES = [
  { id: 0, label: "Hook", start: 0.0, end: 0.19 },
  { id: 1, label: "Store", start: 0.19, end: 0.42 },
  { id: 2, label: "Bill Ink", start: 0.42, end: 0.66 },
  { id: 3, label: "Office", start: 0.66, end: 0.84 },
  { id: 4, label: "11/11", start: 0.84, end: 1.0 },
];

const SWATCHES = [
  { name: "Sage", primary: "#1E6F5C", bg: "#EFF8F4", tag: "30-min organic delivery" },
  { name: "Terracotta", primary: "#D94E2A", bg: "#FFF4EF", tag: "Fresh daily essentials" },
  { name: "Royal Teal", primary: "#0E7C90", bg: "#EEF8FB", tag: "Direct farm-to-door" },
];

export default function NexoraLaunchReelPage() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(32);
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
  // Local progress (0 -> 1) inside the active scene for tactile animations.
  const localP = Math.min(1, Math.max(0, (progress - scene.start) / (scene.end - scene.start)));

  // Scene 1: live typing + swatch morph (Bruno-inspired instant room swaps)
  const storePrompt = "Organic kirana store — sage green, 30-min delivery";
  const typedLen =
    sceneIdx === 1 ? Math.max(6, Math.round(storePrompt.length * Math.min(1, localP * 1.9))) : storePrompt.length;
  const activeSwatch = sceneIdx === 1 ? SWATCHES[Math.min(2, Math.floor(localP * 2.6))] : SWATCHES[0];

  // Scene 2: live SVG marker circle draw + rolling rupee counter (Red Pen-inspired!)
  const strokeDraw = sceneIdx === 2 ? Math.max(0, 1 - Math.min(1, localP * 1.65)) : 1;
  const rollingTotal =
    sceneIdx === 2 ? Math.round(330 * Math.min(1, localP * 1.8)) : 330;

  const isDark = sceneIdx === 2 || sceneIdx === 4;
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
          0%, 100% { transform: scaleY(0.35); }
          50% { transform: scaleY(1); }
        }
        .nx-bot-bob { animation: nxFloatBot 3.4s ease-in-out infinite; }
      `}</style>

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

      {/* Top Chrome (hidden in Clean Record Mode) */}
      {!recordMode && (
        <div className="mb-3 flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-2 text-xs">
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Studio
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {/* 16:9 X Desktop / 9:16 Reels Toggle */}
            <div className="flex items-center rounded-full bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setAspect("16:9")}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold transition ${
                  !isVertical ? "bg-white text-[#141110]" : "text-white/70"
                }`}
              >
                <RectangleHorizontal className="h-3.5 w-3.5" /> 16:9
              </button>
              <button
                type="button"
                onClick={() => setAspect("9:16")}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold transition ${
                  isVertical ? "bg-white text-[#141110]" : "text-white/70"
                }`}
              >
                <RectangleVertical className="h-3.5 w-3.5" /> 9:16
              </button>
            </div>
            <a
              href="/nexora-launch-vo.mp3"
              download="nexora-bulbul-voiceover.mp3"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" /> Bulbul MP3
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

      {/* ANCHORED LIVING STAGE (16:9 OR 9:16) */}
      <div
        onClick={() => {
          if (recordMode) setRecordMode(false);
        }}
        className={`relative overflow-hidden rounded-[2rem] border border-white/15 shadow-[0_48px_120px_-30px_rgba(0,0,0,0.9)] transition-all duration-500 ${
          isVertical ? "aspect-[9/16] w-full max-w-[400px]" : "aspect-video w-full max-w-[1120px]"
        } ${isDark ? "bg-[#0E1319] text-[#F8FAFC]" : "bg-[#FAF4EE] text-[#141110]"}`}
      >
        {/* Subtle radial spotlight vignette (Red Pen visual focus!) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? "radial-gradient(circle at 50% 42%, rgba(14,124,144,0.22), transparent 62%)"
              : "radial-gradient(circle at 50% 42%, rgba(245,166,35,0.20), transparent 64%)",
          }}
        />
        {/* Paper grid texture for tactile craft feel */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: isDark
              ? "radial-gradient(#ffffff 1px, transparent 1px)"
              : "radial-gradient(#1D1614 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
        />

        {/* Top-left anchored brand pill */}
        <div className="absolute left-5 top-5 z-20 flex items-center gap-2">
          <span className="h-7 w-7 overflow-hidden rounded-lg border border-current/15 bg-[#FAF4EE]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/nexora-hero-bot.jpg" alt="NEXORA" className="h-full w-full object-cover" />
          </span>
          <span
            className="text-sm font-extrabold tracking-tight"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            NEXORA
          </span>
          <span className="rounded-full bg-[#D94E2A] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
            Sarvam AI
          </span>
        </div>

        {/* ANCHORED LIVING 3D MASCOT (Bruno-style continuous character!) */}
        <div
          className={`pointer-events-none absolute z-10 transition-all duration-500 ${
            sceneIdx === 0
              ? isVertical
                ? "left-1/2 top-[22%] h-36 w-36 -translate-x-1/2"
                : "right-[9%] top-[18%] h-44 w-44"
              : sceneIdx === 4
                ? isVertical
                  ? "left-1/2 top-[12%] h-28 w-28 -translate-x-1/2"
                  : "right-8 bottom-8 h-28 w-28"
                : isVertical
                  ? "right-4 top-4 h-12 w-12 opacity-90"
                  : "right-6 top-5 h-14 w-14 opacity-95"
          }`}
        >
          <div className="nx-bot-bob relative h-full w-full">
            <span
              className={`absolute inset-0 rounded-full blur-xl ${
                isDark ? "bg-[#0E7C90]/40" : "bg-[#F5A623]/35"
              }`}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nexora-hero-bot.jpg"
              alt="NEXORA companion"
              className={`relative h-full w-full rounded-[2rem] object-cover shadow-2xl ${
                isDark ? "border-2 border-white/25" : "border-2 border-white"
              }`}
            />
          </div>
        </div>

        {/* SCENE 0: HOOK (ultra-short scroll stopper!) */}
        <div
          className={`absolute inset-0 flex flex-col justify-center px-7 transition-all duration-500 ${
            isVertical ? "items-center text-center pt-28" : "items-start pl-14 pr-56 text-left"
          } ${sceneIdx === 0 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"}`}
        >
          <div className="mb-4 flex flex-wrap gap-1.5 text-[11px] font-bold opacity-55 line-through">
            {["CRM", "Billing", "Website", "Excel GST"].map((x) => (
              <span key={x} className="rounded-full border border-current/25 px-2.5 py-0.5">
                {x}
              </span>
            ))}
          </div>
          <h1
            className={`font-extrabold leading-[0.98] tracking-[-0.045em] ${
              isVertical ? "text-5xl" : "text-[clamp(38px,5.8vw,78px)]"
            }`}
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Say it once.
            <br />
            <span className="relative inline-block">
              <span className="relative z-10">Watch it run.</span>
              <span className="absolute bottom-1 left-0 right-0 -z-0 h-3 bg-[#F5A623]" />
            </span>
          </h1>
          <p className="mt-4 max-w-md text-xs font-medium opacity-75 sm:text-base">
            One voice &amp; camera OS for startups, sellers &amp; Indian retailers.
          </p>
          {/* Animated live voice bars */}
          <div className="mt-5 flex h-6 items-center gap-1">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <span
                key={i}
                className="w-1.5 h-full rounded-full bg-[#D94E2A]"
                style={{
                  animation: `nxBarPulse 0.85s ease-in-out ${i * 0.08}s infinite`,
                }}
              />
            ))}
          </div>
        </div>

        {/* SCENE 1: LIVE TYPING + CURSOR CLICK + SWATCH MORPH (glm5.3-flash) */}
        <div
          className={`absolute inset-0 flex flex-col justify-center gap-5 px-7 transition-all duration-500 ${
            isVertical ? "pt-14" : "grid grid-cols-[1fr_1.05fr] items-center gap-8 px-14"
          } ${sceneIdx === 1 ? "translate-y-0 opacity-100" : "translate-y-5 pointer-events-none opacity-0"}`}
        >
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFE6DC] px-3 py-1 text-[11px] font-bold text-[#973311]">
              <Mic className="h-3.5 w-3.5" /> Speak in 11 languages
            </span>
            <h2
              className={`font-extrabold leading-[1.02] tracking-tight ${
                isVertical ? "text-4xl" : "text-[clamp(28px,3.9vw,50px)]"
              }`}
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              Live store built.
            </h2>
            <p className="text-xs opacity-70 sm:text-sm">
              Just describe it — glm5.3-flash publishes straight to your real inventory.
            </p>
            <div className="rounded-2xl border border-[#DEC0B8] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#141110] shadow-sm">
              &ldquo;{storePrompt.slice(0, typedLen)}
              <span className="inline-block h-3.5 w-0.5 animate-pulse bg-[#D94E2A] align-middle" />
              &rdquo;
            </div>
            {/* Bruno-style chunky color swatches */}
            <div className="flex items-center gap-2 pt-1">
              {SWATCHES.map((sw) => (
                <span
                  key={sw.name}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${
                    activeSwatch.name === sw.name
                      ? "border-[#141110] bg-white shadow-sm scale-105"
                      : "border-transparent bg-black/5 opacity-60"
                  }`}
                >
                  <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: sw.primary }} />
                  {sw.name}
                </span>
              ))}
            </div>
          </div>

          <div
            className="relative -rotate-1 rounded-3xl border border-black/10 p-5 shadow-2xl transition-colors duration-500"
            style={{ backgroundColor: activeSwatch.bg }}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="inline-flex items-center gap-1" style={{ color: activeSwatch.primary }}>
                <Globe className="h-3.5 w-3.5" /> /store/your-shop
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-white"
                style={{ backgroundColor: activeSwatch.primary }}
              >
                Live
              </span>
            </div>
            <h3
              className="mt-3 text-xl font-extrabold text-[#141110]"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              Fresh Kirana, Jaipur
            </h3>
            <p className="mt-1 text-xs text-[#4F403B]">{activeSwatch.tag}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#241916]">
                11-lang Mayura
              </span>
              <span
                className="relative inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-[11px] font-bold text-white shadow-md"
                style={{ backgroundColor: activeSwatch.primary }}
              >
                Order Now
                <MousePointer2
                  className="absolute -bottom-3 -right-2 h-5 w-5 text-[#141110] drop-shadow transition-transform duration-300"
                  style={{
                    transform:
                      localP > 0.55
                        ? "translate(-6px, -6px) scale(0.9)"
                        : "translate(18px, 14px) scale(1)",
                  }}
                />
              </span>
            </div>
          </div>
        </div>

        {/* SCENE 2: TACTILE PAPER RECEIPT + LIVE SVG RED MARKER CIRCLE (Red Pen inspired!) */}
        <div
          className={`absolute inset-0 flex flex-col justify-center gap-5 px-7 transition-all duration-500 ${
            isVertical ? "pt-14" : "grid grid-cols-[1.02fr_1fr] items-center gap-10 px-14"
          } ${sceneIdx === 2 ? "translate-y-0 opacity-100" : "translate-y-5 pointer-events-none opacity-0"}`}
        >
          {/* Tilted Perforated Paper Receipt */}
          <div className="relative mx-auto w-full max-w-sm -rotate-2 rounded-t-2xl bg-[#FAF6F0] p-5 text-[#141110] shadow-[0_30px_70px_-15px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between border-b border-dashed border-[#C7B7AB] pb-2 font-mono text-[10px] uppercase tracking-wider text-[#6F5A53]">
              <span>Supplier Bill · Scanned</span>
              <span className="font-bold text-[#0E7C90]">gemma4</span>
            </div>

            <div className="mt-3 space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span>Biscuit × 5</span>
                <span className="tabular-nums">₹50.00</span>
              </div>
              <div className="relative flex items-center justify-between">
                <span>Cooking Oil × 2</span>
                <span className="relative px-1.5 py-0.5 font-bold tabular-nums text-[#C42D1E]">
                  ₹280.00
                  {/* Hand-drawn animated SVG ring! */}
                  <svg
                    viewBox="0 0 110 40"
                    className="pointer-events-none absolute -inset-x-2 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+16px)]"
                    fill="none"
                  >
                    <ellipse
                      cx="55"
                      cy="20"
                      rx="50"
                      ry="15"
                      stroke="#D94E2A"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeDasharray="240"
                      strokeDashoffset={240 * strokeDraw}
                      style={{ transition: "stroke-dashoffset 0.12s linear" }}
                    />
                  </svg>
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-dashed border-[#C7B7AB] pt-2.5">
                <span className="font-bold">Total Check</span>
                <span className="text-xl font-extrabold tabular-nums text-[#D94E2A]">
                  ₹{rollingTotal}
                </span>
              </div>
            </div>

            {/* Perforated bottom receipt edge */}
            <div
              className="absolute inset-x-0 -bottom-2.5 h-3"
              style={{
                background:
                  "repeating-linear-gradient(-45deg, #FAF6F0 0 6px, transparent 6px 12px)",
              }}
            />
          </div>

          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E7C90]/35 px-3 py-1 text-[11px] font-bold text-sky-200">
              <Camera className="h-3.5 w-3.5" /> Live Video Call
            </span>
            <h2
              className={`font-extrabold leading-[1.02] tracking-tight ${
                isVertical ? "text-4xl" : "text-[clamp(28px,3.9vw,50px)]"
              }`}
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              It sees your bill.
            </h2>
            <p className="text-xs text-white/75 sm:text-sm">
              Reads rates, MRP, MFD &amp; expiry aloud — with instant voice barge-in.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[11px] font-semibold text-sky-200">
              <Volume2 className="h-3.5 w-3.5" /> Bulbul v4-flash · Zero hallucination
            </div>
          </div>
        </div>

        {/* SCENE 3: OFFICE ON AUTOPILOT (3 crisp stacked pills!) */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-5 px-7 text-center transition-all duration-500 ${
            sceneIdx === 3 ? "translate-y-0 opacity-100" : "translate-y-5 pointer-events-none opacity-0"
          }`}
        >
          <span className="rounded-full bg-[#E1F3FF] px-3 py-1 text-[11px] font-bold text-[#005C7A]">
            Admin Access · Knowledge Base
          </span>
          <h2
            className={`font-extrabold leading-[1.02] tracking-tight ${
              isVertical ? "text-4xl" : "text-[clamp(28px,4.2vw,54px)]"
            }`}
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Office on autopilot.
          </h2>
          <div className={`grid w-full max-w-3xl gap-3 ${isVertical ? "grid-cols-1" : "grid-cols-3"}`}>
            {[
              ["GST + CA CSV", "CGST/SGST auto-split & 1-click export"],
              ["Party Khata", "Customer udhaar & supplier dues live"],
              ["Company RAG", ".md / .csv FAQs via embeddinggemma-2"],
            ].map(([title, desc]) => (
              <div
                key={title}
                className="rounded-2xl border border-[#DEC0B8] bg-white p-4 text-left shadow-md"
              >
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#141110]">
                  <CheckCircle2 className="h-4 w-4 text-[#1E9E5A]" /> {title}
                </p>
                <p className="mt-1 text-xs text-[#57423C]">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* SCENE 4: ALL 11/11 SARVAM PROOF & CTA */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-4 px-7 text-center transition-all duration-500 ${
            isVertical ? "pt-24" : ""
          } ${sceneIdx === 4 ? "scale-100 opacity-100" : "scale-95 pointer-events-none opacity-0"}`}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-3 py-1 text-[11px] font-bold text-white">
            <Sparkles className="h-3.5 w-3.5" /> #SarvamYearEndHackathon
          </span>
          <h2
            className={`font-extrabold leading-[1.02] tracking-tight ${
              isVertical ? "text-4xl" : "text-[clamp(28px,5vw,62px)]"
            }`}
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            All 11 Sarvam APIs.
          </h2>
          <div className="flex max-w-2xl flex-wrap justify-center gap-1.5">
            {ALL_SARVAM.map((m) => (
              <span
                key={m}
                className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold"
              >
                {m}
              </span>
            ))}
          </div>
          <div className="rounded-full bg-[#F5A623] px-5 py-2 text-[11px] font-extrabold text-[#141110] sm:text-sm">
            Try free · Live on AWS
          </div>
          <p className="font-mono text-[10px] text-white/60">
            32/32 tests · 23 routes · Voices by Sarvam Bulbul
          </p>
        </div>

        {/* Bottom razor progress bar */}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-current/10">
          <div
            className="h-full bg-gradient-to-r from-[#D94E2A] to-[#F5A623] transition-[width] duration-75"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>

      {/* Controls */}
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
    </div>
  );
}
