"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  FileText,
  Layers,
  Menu,
  Mic,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  X,
} from "lucide-react";

const STORY_STEPS = [
  {
    num: "01",
    tag: "LIVE VIDEO & SCREEN",
    title: "Floating over ANY browser or app.",
    desc: "Share your camera, any browser tab, or entire screen — Docs, Gmail, X, Zoom, YouTube, or LeetCode. Saaras v4, gemma4 Vision, and Bulbul v4-flash answer live with an optional Pop Out window.",
    userBubble: "Explain this LeetCode problem in Hindi and write clean Python.",
    aiBadge: "Screen Share · gemma4",
    aiText: "Use Sliding Window + HashMap for O(n) time — full runnable code ready. Verified Accepted at 0 ms runtime (3/3 test cases).",
    chips: ["ANY Tab / App", "gemma4 Vision", "0 ms LeetCode Proof", "Pop Out PiP"],
  },
  {
    num: "02",
    tag: "LIVE PHONE CALLS",
    title: "NEXORA literally calls your phone.",
    desc: "Connected to our real Sarvam Samvaad Indian number (+91 79658 65417). Get instant outbound reminder calls that greet you with the exact task — or call in for tasks, SKUs, stock, tickets & expiry alerts.",
    userBubble: "Schedule a call on my number with the payment reminder.",
    aiBadge: "Samvaad · +91 79658 65417",
    aiText: "Namaste! Calling your phone live with your exact reminder — plus 5 inbound voice webhook tools active on the same line.",
    chips: ["Real Outbound Call", "On-Start Hook", "5 Inbound Tools", "11 Languages"],
  },
  {
    num: "03",
    tag: "GOOGLE WORKSPACE",
    title: "Hands-free Calendar, Gmail & Sheets.",
    desc: "Say it once in Hinglish — Google Calendar events auto-create with IST parsing, emails draft cleanly (self-copies auto-send, third-party sends stay human-gated), and Invoices/Inventory/Khata export straight to Sheets.",
    userBubble: "Schedule a meeting tomorrow 11 AM on Google Calendar and mail me.",
    aiBadge: "Calendar + Gmail · Done",
    aiText: "Added directly to your Google Calendar for tomorrow 11:00 AM IST and emailed a confirmation copy straight to your Gmail.",
    chips: ["Auto Calendar", "Send via Gmail", "Sheets Export", "Auto-Heal Auth"],
  },
  {
    num: "04",
    tag: "STORE, GST & DECKS",
    title: "Snap, bill, publish & export.",
    desc: "Snap any packet for MRP/expiry OCR, speak a GST bill, launch a themed /store/[slug] with WhatsApp Order Bag, and export Soundbox alerts, live charts, 4-sheet .xlsx workbooks, and 16:9 .pptx decks.",
    userBubble: "Organic kirana store — sage green theme, 30-min delivery.",
    aiBadge: "glm5.3-flash · Published",
    aiText: "Your live storefront is ready with live stock, expiry deals, Mayura translation, WhatsApp Order Bag, and downloadable exports.",
    chips: ["glm5.3-flash", "Soundbox AI", ".xlsx + .pptx", "Human Gated"],
  },
];

const LANG_EXAMPLES = [
  {
    id: "hinglish",
    label: "HINGLISH",
    script: "Kal subah 10 baje Priya ko payment reminder aur stock update bhej dena.",
    parsed: ["Reminder", "Priya", "Tomorrow 10 AM", "Approval gated"],
  },
  {
    id: "hi",
    label: "हिन्दी",
    script: "कल सुबह 10 बजे प्रिया को पेमेंट रिमाइंडर और स्टॉक अपडेट याद दिलाना।",
    parsed: ["रिमाइंडर", "प्रिया", "कल 10 AM", "Approval gated"],
  },
  {
    id: "ta",
    label: "தமிழ்",
    script: "நாளை காலை 10 மணிக்கு பிரியாவுக்கு பின்தொடர்வு நினைவூட்டல் அமை.",
    parsed: ["Reminder", "Priya", "Tomorrow 10 AM", "Approval gated"],
  },
  {
    id: "mr",
    label: "मराठी",
    script: "उद्या सकाळी 10 वाजता प्रियाला फॉलो-अप रिमाइंडर आणि स्टॉक अपडेट ठेवा.",
    parsed: ["Reminder", "Priya", "Tomorrow 10 AM", "Approval gated"],
  },
];

const ECOSYSTEM = [
  "Sarvam 105B",
  "Token Factory",
  "Sarvam Prism",
  "Saaras",
  "Bulbul",
  "Dictate",
  "Mayura / Sarvam Translate",
  "Document AI",
  "Voice Agents",
  "Content Studio",
  "Cowork",
];

export function NexoraShowcase() {
  const [scrollPct, setScrollPct] = useState(0);
  const [isDarkNav, setIsDarkNav] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [activeLang, setActiveLang] = useState(LANG_EXAMPLES[0]);

  const storyRef = useRef<HTMLElement | null>(null);
  const platformRef = useRef<HTMLElement | null>(null);
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollPct(Math.min(1, Math.max(0, window.scrollY / max)));

      const headerY = 56;
      const inDark = [storyRef.current, platformRef.current].some((el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.top <= headerY && r.bottom > headerY;
      });
      setIsDarkNav(inDark);

      // Update active sticky story step smoothly based on scroll position.
      if (storyRef.current) {
        const sr = storyRef.current.getBoundingClientRect();
        if (sr.top < window.innerHeight * 0.5 && sr.bottom > 180) {
          let bestIdx = 0;
          let bestDist = Infinity;
          stepRefs.current.forEach((btn, idx) => {
            if (!btn) return;
            const br = btn.getBoundingClientRect();
            const d = Math.abs(br.top + br.height / 2 - window.innerHeight * 0.42);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = idx;
            }
          });
          setActiveStep(bestIdx);
        }
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const currentStep = STORY_STEPS[activeStep];

  return (
    <div
      id="top"
      className="min-h-screen bg-[#FBF7F4] text-[#1D1614]"
      style={{ fontFamily: "var(--font-pt-sans), var(--font-devanagari), sans-serif" }}
    >
      {/* Adaptive Frosted Top Nav + Scroll Progress Line */}
      <header
        className={`fixed inset-x-0 top-0 z-40 border-b backdrop-blur-md transition-colors duration-300 ${
          isDarkNav
            ? "border-white/10 bg-[#0F1117]/85 text-[#F8FAFC]"
            : "border-[#E9DCD5]/80 bg-[#FBF7F4]/85 text-[#1D1614]"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-5 md:px-7">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="h-9 w-9 overflow-hidden rounded-xl border border-[#E9DCD5] bg-[#FBF7F4] shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/nexora-hero-bot.jpg"
                alt="NEXORA"
                className="h-full w-full object-cover"
              />
            </span>
            <span
              className="text-xl font-bold tracking-tight"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              NEXORA
            </span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium md:flex">
            <a href="#story" className="opacity-80 transition hover:opacity-100">
              How it works
            </a>
            <a href="#languages" className="opacity-80 transition hover:opacity-100">
              Languages
            </a>
            <a href="#platform" className="opacity-80 transition hover:opacity-100">
              Platform
            </a>
            <Link
              href="/store/kaveri-retail-demo"
              className="opacity-80 transition hover:opacity-100"
            >
              Live Shop
            </Link>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              href="/integrations"
              className="text-sm font-medium opacity-75 transition hover:opacity-100"
            >
              Connectors
            </Link>
            <Link
              href="/vyapar"
              className="text-sm font-medium opacity-75 transition hover:opacity-100"
            >
              Admin Access
            </Link>
            <Link
              href="/knowledge"
              className="text-sm font-medium opacity-75 transition hover:opacity-100"
            >
              Knowledge
            </Link>
            <Link
              href="/reel"
              className="text-sm font-medium text-[#D94E2A] transition hover:opacity-80"
            >
              Watch Reel
            </Link>
            <Link
              href="/studio"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-5 py-2 text-sm font-bold text-white shadow-[0_8px_22px_-8px_rgba(217,78,42,0.75)] transition hover:-translate-y-0.5 hover:bg-[#C2411F]"
            >
              Open Studio <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Hairline Scroll Progress Bar */}
        <div className="h-[3px] w-full overflow-hidden bg-transparent">
          <div
            className="h-full origin-left bg-gradient-to-r from-[#D94E2A] to-[#F5A623]"
            style={{ transform: `scaleX(${scrollPct})` }}
          />
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div
            className={`border-t px-5 py-4 md:hidden ${
              isDarkNav
                ? "border-white/10 bg-[#0F1117]/95 text-white"
                : "border-[#E9DCD5] bg-[#FBF7F4]/95 text-[#1D1614]"
            }`}
          >
            <div className="flex flex-col divide-y divide-current/10 text-lg font-semibold">
              <a href="#story" onClick={() => setMobileMenuOpen(false)} className="py-3">
                How it works
              </a>
              <a href="#languages" onClick={() => setMobileMenuOpen(false)} className="py-3">
                Languages
              </a>
              <a href="#platform" onClick={() => setMobileMenuOpen(false)} className="py-3">
                Platform
              </a>
              <Link
                href="/store/kaveri-retail-demo"
                onClick={() => setMobileMenuOpen(false)}
                className="py-3"
              >
                Live Shop Demo
              </Link>
              <Link
                href="/studio"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[#D94E2A] py-3 text-base font-bold text-white"
              >
                Launch Voice Studio <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* SECTION 1: HERO (Light Warm Porcelain) */}
      <section className="relative overflow-hidden pt-28 pb-16 md:pt-36 md:pb-24">
        <div className="pointer-events-none absolute right-[-8%] top-20 h-[420px] w-[420px] rounded-full bg-[#F5A623]/12 blur-3xl" />
        <div className="pointer-events-none absolute left-[-10%] bottom-10 h-[360px] w-[360px] rounded-full bg-[#0E7C90]/10 blur-3xl" />

        <div className="mx-auto max-w-[1240px] px-5 md:px-7">
          <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="space-y-6">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#57423C]">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#D94E2A] ring-4 ring-[#D94E2A]/20" />
                Live on AWS · Powered by Sarvam AI
              </p>

              <h1
                className="text-[clamp(46px,6.8vw,94px)] font-extrabold leading-[0.98] tracking-[-0.045em] text-[#141110]"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                Say it once.
                <br />
                <span className="relative inline-block">
                  <span className="relative z-10">Watch it run.</span>
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-0 right-0 -z-0 h-3 bg-[#F5A623] md:bottom-2 md:h-4"
                  />
                </span>
              </h1>

              <p className="max-w-xl text-lg leading-relaxed text-[#4F403B] md:text-xl">
                The voice, camera &amp; live-video AI operating system for startups, e-commerce
                sellers, small teams, and Indian retailers. Solve issues on video calls, build live
                stores with <code className="text-sm">glm5.3</code>, run GST &amp; Khata, and ground
                answers in your own Knowledge Base.
              </p>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <Link
                  href="/studio"
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#D94E2A] px-7 py-4 text-base font-bold text-white shadow-[0_14px_32px_-12px_rgba(217,78,42,0.8)] transition hover:-translate-y-0.5 hover:bg-[#C2411F] active:scale-[0.98]"
                >
                  <Mic className="h-5 w-5" /> Launch Studio Free
                </Link>
                <Link
                  href="/reel"
                  className="group inline-flex items-center gap-1.5 border-b-2 border-[#D94E2A] pb-1 text-base font-bold text-[#1D1614]"
                >
                  Watch 16s Launch Reel
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-semibold text-[#6F5A53]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#1E9E5A]" /> Zero login wall to try
                </span>
                <span>Live phone +91 79658 65417</span>
                <span>38/38 backend tests passing</span>
              </div>
            </div>

            {/* Right: Original 3D NEXORA Companion Centerpiece */}
            <div className="relative mx-auto flex w-full max-w-[440px] flex-col items-center justify-center">
              <div className="relative flex aspect-square w-full items-center justify-center">
                <span className="nx-mic-ring pointer-events-none absolute h-[74%] w-[74%] rounded-full border-2 border-[#D94E2A]/25" />
                <span
                  className="nx-mic-ring pointer-events-none absolute h-[74%] w-[74%] rounded-full border border-[#0E7C90]/25"
                  style={{ animationDelay: "0.9s" }}
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/nexora-hero-bot.jpg"
                  alt="NEXORA 3D voice and camera AI companion"
                  className="nx-float relative z-10 h-full w-full rounded-[2.5rem] object-contain mix-blend-multiply drop-shadow-[0_28px_40px_rgba(29,22,20,0.14)]"
                />

                {/* Subtle Floating Capability Pills */}
                <div className="absolute -left-2 top-8 z-20 hidden rounded-2xl border border-[#E9DCD5] bg-white/95 px-3.5 py-2 text-xs font-bold text-[#1D1614] shadow-lg backdrop-blur-sm sm:flex sm:items-center sm:gap-2">
                  <Mic className="h-3.5 w-3.5 text-[#D94E2A]" /> Saaras v4 · ~1.1s
                </div>
                <div className="absolute -right-2 bottom-12 z-20 hidden rounded-2xl border border-[#E9DCD5] bg-white/95 px-3.5 py-2 text-xs font-bold text-[#1D1614] shadow-lg backdrop-blur-sm sm:flex sm:items-center sm:gap-2">
                  <Camera className="h-3.5 w-3.5 text-[#0E7C90]" /> gemma4 Packet Scan
                </div>
              </div>
            </div>
          </div>

          {/* Ecosystem Trust Strip */}
          <div className="mt-16 border-t border-[#E9DCD5] pt-8">
            <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#7A645C]">
              Powered by all 11 Sarvam AI products &amp; deployed on AWS Amplify + ECS Express Mode
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-bold text-[#57423C]/85">
              {ECOSYSTEM.map((item) => (
                <span key={item} className="whitespace-nowrap">
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: STICKY 4-STEP SCROLLYTELLING (Deep Midnight Obsidian) */}
      <section
        id="story"
        ref={storyRef}
        className="bg-[#0F1117] py-20 text-[#F8FAFC] md:py-28"
      >
        <div className="mx-auto max-w-[1240px] px-5 md:px-7">
          <div className="mb-12 max-w-2xl space-y-3">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#F5A623]">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#D94E2A] ring-4 ring-[#D94E2A]/25" />
              How it works
            </p>
            <h2
              className="text-[clamp(34px,4.6vw,58px)] font-bold leading-[1.04] tracking-[-0.035em]"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              From voice to verified action in four beats.
            </h2>
          </div>

          <div className="grid items-start gap-12 lg:grid-cols-[1fr_420px]">
            {/* Left: Interactive 4 Steps */}
            <div className="space-y-4">
              {STORY_STEPS.map((step, idx) => {
                const active = idx === activeStep;
                return (
                  <button
                    key={step.num}
                    ref={(el) => {
                      stepRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={`block w-full rounded-2xl border p-6 text-left transition-all duration-300 ${
                      active
                        ? "border-[#D94E2A]/70 bg-[#171B24] opacity-100 shadow-[0_20px_50px_-24px_rgba(217,78,42,0.45)]"
                        : "border-white/10 bg-transparent opacity-50 hover:opacity-80"
                    }`}
                  >
                    <p
                      className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#F5A623]"
                      style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                    >
                      {step.num} · {step.tag}
                    </p>
                    <h3
                      className="mt-2 text-2xl font-bold tracking-tight text-white md:text-3xl"
                      style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
                    >
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#A7B0C0] md:text-base">
                      {step.desc}
                    </p>
                  </button>
                );
              })}

              {/* Step progress bar */}
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-[#D94E2A] to-[#F5A623] transition-all duration-300"
                  style={{ width: `${((activeStep + 1) / STORY_STEPS.length) * 100}%` }}
                />
              </div>
            </div>

            {/* Right: Pinned Realistic Phone Frame */}
            <div className="lg:sticky lg:top-24">
              <div className="mx-auto w-full max-w-[330px] rounded-[3rem] border-[8px] border-[#262C3B] bg-[#FBF7F4] p-4 text-[#1D1614] shadow-[0_48px_90px_-30px_rgba(0,0,0,0.8)]">
                {/* Dynamic Island notch */}
                <div className="mx-auto mb-4 h-6 w-24 rounded-full bg-[#141110]" />

                {/* In-phone minimal header */}
                <div className="flex items-center justify-between border-b border-[#E9DCD5] pb-2.5">
                  <span
                    className="text-base font-bold text-[#D94E2A]"
                    style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
                  >
                    NEXORA
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF3E4] px-2 py-0.5 text-[10px] font-bold text-[#0F472A]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#1E9E5A]" /> Live
                  </span>
                </div>

                {/* Live synced screen content */}
                <div className="min-h-[300px] space-y-3 py-5">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#FFE6DC] px-3.5 py-2.5 text-xs font-medium text-[#1D1614]">
                      {currentStep.userBubble}
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="max-w-[92%] space-y-2 rounded-2xl rounded-bl-sm border border-[#E9DCD5] bg-white p-3.5 text-xs shadow-xs">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF1ED] px-2 py-0.5 text-[10px] font-bold text-[#D94E2A]">
                        <Sparkles className="h-2.5 w-2.5" /> {currentStep.aiBadge}
                      </span>
                      <p className="leading-relaxed text-[#342824]">{currentStep.aiText}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {currentStep.chips.map((c) => (
                          <span
                            key={c}
                            className="rounded-full border border-[#E9DCD5] bg-[#FBF7F4] px-2 py-0.5 text-[10px] font-bold text-[#57423C]"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Phone Composer Bar */}
                <div className="flex items-center justify-between rounded-full border border-[#E9DCD5] bg-white px-2.5 py-1.5 shadow-sm">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF1ED] text-[#D94E2A]">
                    <Camera className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-medium text-[#8B716A]">
                    {currentStep.tag === "SPEAK" ? "Listening…" : "Speak or snap packet…"}
                  </span>
                  <Link
                    href="/studio"
                    aria-label="Open live Voice Studio"
                    className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#D94E2A] text-white"
                  >
                    <span className="nx-mic-ring absolute inset-0 rounded-full border-2 border-[#D94E2A]" />
                    <Mic className="relative h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: MULTILINGUAL PROOF + REAL BENCHMARKS (Light Warm Porcelain) */}
      <section id="languages" className="bg-[#FBF7F4] py-20 md:py-28">
        <div className="mx-auto max-w-[1240px] px-5 md:px-7">
          <div className="max-w-3xl space-y-4">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#57423C]">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#0E7C90] ring-4 ring-[#0E7C90]/20" />
              Built for how India speaks
            </p>
            <h2
              className="text-[clamp(34px,5vw,64px)] font-extrabold leading-[1.02] tracking-[-0.04em] text-[#141110]"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              No English menus. No typing. Still heard.
            </h2>
            <p className="max-w-2xl text-lg text-[#57423C]">
              Speak the exact same request in Hinglish, Hindi, Tamil, or Marathi — Saaras v4 catches
              mixed speech, sarvam-105b-conversations parses cleanly, and Bulbul v4-flash answers in
              the same voice rhythm.
            </p>
          </div>

          {/* Language Switcher Card */}
          <div className="mt-10 rounded-3xl border border-[#E9DCD5] bg-white p-6 shadow-sm md:p-8">
            <div className="flex flex-wrap gap-2">
              {LANG_EXAMPLES.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setActiveLang(lang)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold tracking-wide transition ${
                    activeLang.id === lang.id
                      ? "bg-[#141110] text-white"
                      : "border border-[#E9DCD5] bg-[#FBF7F4] text-[#57423C] hover:border-[#D94E2A]/50"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
            <p
              className="mt-6 text-2xl font-bold leading-snug text-[#1D1614] md:text-4xl"
              style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
            >
              &ldquo;{activeLang.script}&rdquo;
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {activeLang.parsed.map((chip) => (
                <span
                  key={chip}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FFF1ED] px-3 py-1 text-xs font-bold text-[#973311]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> {chip}
                </span>
              ))}
            </div>
          </div>

          {/* 3 Verified Live Benchmarks */}
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-[#E9DCD5] bg-white p-6">
              <p
                className="text-4xl font-extrabold tracking-tight text-[#D94E2A] md:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                ~1.1s
              </p>
              <p className="mt-2 text-sm font-semibold text-[#342824]">
                Live JSON extraction on <code className="text-xs">sarvam-105b-conversations</code>{" "}
                (down from ~14s default reasoning).
              </p>
            </div>
            <div className="rounded-2xl border border-[#E9DCD5] bg-white p-6">
              <p
                className="text-4xl font-extrabold tracking-tight text-[#0E7C90] md:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                909ms
              </p>
              <p className="mt-2 text-sm font-semibold text-[#342824]">
                Time-to-first-byte audio streaming via{" "}
                <code className="text-xs">Bulbul v4-flash</code> so replies feel instant.
              </p>
            </div>
            <div className="rounded-2xl border border-[#E9DCD5] bg-white p-6">
              <p
                className="text-4xl font-extrabold tracking-tight text-[#141110] md:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                11
              </p>
              <p className="mt-2 text-sm font-semibold text-[#342824]">
                Indian languages supported across speech-to-text, form editing, and spoken reply.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: PLATFORM BENTO FOR EVERY BUSINESS (Dark Midnight) */}
      <section
        id="platform"
        ref={platformRef}
        className="bg-[#0F1117] py-20 text-[#F8FAFC] md:py-28"
      >
        <div className="mx-auto max-w-[1240px] px-5 md:px-7">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#F5A623]">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#0E7C90] ring-4 ring-[#0E7C90]/25" />
                Built for every team
              </p>
              <h2
                className="text-[clamp(32px,4.5vw,56px)] font-bold leading-[1.05] tracking-[-0.035em]"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                Startups, e-commerce, retail &amp; creators — one core.
              </h2>
            </div>
            <Link
              href="/studio"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-[#141110] transition hover:bg-[#F5A623]"
            >
              Try NEXORA Now <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Users,
                title: "Live Video & Voice Studio",
                body: "ChatGPT-style UI, + file/photo menu, Gemini Live-style video call, and WhatsApp/Drive voice launcher.",
                href: "/studio",
                cta: "Open Studio",
              },
              {
                icon: Store,
                title: "glm5.3 Store Builder",
                body: "Describe your shop once — live themed /store/[slug] synced to inventory, expiry deals & Mayura translate.",
                href: "/store/kaveri-retail-demo",
                cta: "View Live Storefront",
              },
              {
                icon: FileText,
                title: "Admin Access (GST & Khata)",
                body: "CGST/SGST bills, Party Khata dues, 1-click Bill-to-Stock, and downloadable CA-ready CSV exports.",
                href: "/vyapar",
                cta: "Open Admin Access",
              },
              {
                icon: Camera,
                title: "Knowledge Base & RAG",
                body: "Upload .txt/.md/.csv FAQs — Sarvam embeddinggemma-2 grounds live Voice & Video answers in your policies.",
                href: "/knowledge",
                cta: "Open Knowledge Base",
              },
            ].map(({ icon: Icon, title, body, href, cta }) => (
              <Link
                key={title}
                href={href}
                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#171B24] p-6 transition hover:-translate-y-1 hover:border-[#D94E2A]/60"
              >
                <div>
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#D94E2A]/15 text-[#F5A623]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3
                    className="mt-5 text-xl font-bold text-white"
                    style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
                  >
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#A7B0C0]">{body}</p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1 text-xs font-bold text-[#F5A623]">
                  {cta} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>

          {/* Trust Banner */}
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-5 text-sm text-[#A7B0C0]">
            <span className="inline-flex items-center gap-2 font-semibold text-white">
              <ShieldCheck className="h-5 w-5 text-[#1E9E5A]" /> Honest governance &amp; anti-bot rate limits live on AWS
            </span>
            <span className="inline-flex items-center gap-2 text-xs">
              <Layers className="h-4 w-4 text-[#F5A623]" /> Per-IP sliding-window protection · Tenant-isolated JWT
            </span>
          </div>

          {/* Footer */}
          <footer className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-[#8D96A8]">
            <div>
              <p className="font-bold text-white">NEXORA — Voice-First AI Workforce &amp; Business OS</p>
              <p className="mt-0.5">#SarvamYearEndHackathon · Track 5: Stop Procrastinating</p>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-semibold">
              <Link href="/studio" className="hover:text-white">
                Studio
              </Link>
              <Link href="/store/kaveri-retail-demo" className="hover:text-white">
                Live Shop
              </Link>
              <a
                href="https://github.com/dev200413y/NEXORA-AI-Workforce-Business-Operating-System"
                target="_blank"
                rel="noreferrer"
                className="hover:text-white"
              >
                GitHub
              </a>
            </div>
          </footer>
        </div>
      </section>

      {/* Persistent Floating Companion Launcher (opens live /studio from any scroll depth!) */}
      <Link
        href="/studio"
        aria-label="Open live NEXORA voice studio"
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 rounded-full border border-[#E9DCD5] bg-[#141110] py-1.5 pl-1.5 pr-4 text-xs font-bold text-white shadow-[0_18px_40px_-10px_rgba(20,17,16,0.55)] transition hover:-translate-y-0.5 hover:bg-[#D94E2A]"
      >
        <span className="relative h-8 w-8 overflow-hidden rounded-full border border-white/20 bg-[#FBF7F4]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/nexora-hero-bot.jpg"
            alt="NEXORA"
            className="h-full w-full object-cover"
          />
        </span>
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#1E9E5A] opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#1E9E5A]" />
        </span>
        Ask NEXORA
      </Link>
    </div>
  );
}
