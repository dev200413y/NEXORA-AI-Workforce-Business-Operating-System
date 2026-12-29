"use client";

import React, { useEffect, useState } from "react";
import { Mic, Sparkles, Square, Volume2 } from "lucide-react";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

export function VoiceOrb({
  state,
  level,
  heardSpeech = false,
  onClick,
}: {
  state: OrbState;
  /** Normalized live microphone volume between 0 and 1 */
  level: number;
  /** True once VAD detected the user has started speaking in the current turn */
  heardSpeech?: boolean;
  onClick: () => void;
}) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPhase((p) => (p + 1) % 360);
    }, 55);
    return () => window.clearInterval(id);
  }, []);

  const scale1 =
    state === "listening"
      ? 1 + level * 0.34 + Math.sin(phase / 8) * 0.04
      : state === "speaking"
        ? 1.06 + Math.sin(phase / 5) * 0.09
        : state === "thinking"
          ? 1.04 + Math.sin(phase / 6) * 0.04
          : 1 + Math.sin(phase / 18) * 0.03;

  const scale2 =
    state === "listening"
      ? 1.14 + level * 0.48 + Math.cos(phase / 10) * 0.05
      : state === "speaking"
        ? 1.18 + Math.cos(phase / 6) * 0.1
        : state === "thinking"
          ? 1.16
          : 1.12 + Math.sin(phase / 20) * 0.035;

  const bars = Array.from({ length: 24 }, (_, idx) => {
    const centerWeight = 1 - Math.abs(idx - 11.5) / 14;
    const wave = Math.abs(Math.sin((phase + idx * 19) * (Math.PI / 180)));
    if (state === "listening") return 6 + (level * 30 + wave * 18) * centerWeight;
    if (state === "speaking") return 7 + wave * 28 * (0.45 + 0.55 * centerWeight);
    if (state === "thinking") return 6 + wave * 14 * (0.5 + 0.5 * centerWeight);
    return 4 + wave * 6 * centerWeight;
  });

  const coreGradient =
    state === "speaking"
      ? "linear-gradient(145deg, #1697B2 0%, #0A617A 58%, #074457 100%)"
      : state === "listening"
        ? "linear-gradient(145deg, #F06A3E 0%, #C7441B 58%, #8F2C0D 100%)"
        : state === "thinking"
          ? "linear-gradient(145deg, #E29B35 0%, #B86419 60%, #7C3D0E 100%)"
          : "linear-gradient(145deg, #EA663A 0%, #B83D18 58%, #862A0F 100%)";

  const coreShadow =
    state === "speaking"
      ? "0 22px 55px -12px rgba(10,97,122,0.58), inset 0 2px 10px rgba(255,255,255,0.38)"
      : state === "thinking"
        ? "0 22px 52px -12px rgba(184,100,25,0.52), inset 0 2px 10px rgba(255,255,255,0.35)"
        : "0 22px 55px -12px rgba(199,68,27,0.58), inset 0 2px 10px rgba(255,255,255,0.36)";

  const haloColor =
    state === "speaking"
      ? "radial-gradient(circle, rgba(14,124,144,0.22) 0%, rgba(14,124,144,0.04) 55%, transparent 74%)"
      : state === "thinking"
        ? "radial-gradient(circle, rgba(217,119,6,0.22) 0%, rgba(217,119,6,0.04) 55%, transparent 74%)"
        : "radial-gradient(circle, rgba(217,78,42,0.22) 0%, rgba(217,78,42,0.04) 55%, transparent 74%)";

  const statusText =
    state === "listening"
      ? heardSpeech
        ? "Hearing you… pause briefly to send"
        : "Mic live — speak naturally anytime"
      : state === "thinking"
        ? "Thinking with Sarvam AI…"
        : state === "speaking"
          ? "Speaking — talk or tap to interrupt"
          : "Tap once for hands-free live voice";

  const dotColor =
    state === "speaking"
      ? "bg-[#0E7C90]"
      : state === "listening"
        ? "bg-[#D94E2A] animate-pulse"
        : state === "thinking"
          ? "bg-[#D97706] animate-pulse"
          : "bg-[#1E9E5A]";

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="relative flex h-44 w-44 items-center justify-center sm:h-48 sm:w-48">
        {/* Soft volumetric halo */}
        <span
          className="pointer-events-none absolute h-44 w-44 rounded-full transition-transform duration-150 sm:h-48 sm:w-48"
          style={{ transform: `scale(${scale2})`, background: haloColor }}
        />

        {/* Crisp glass outer ring */}
        <span
          className="pointer-events-none absolute h-36 w-36 rounded-full border border-white/80 bg-white/35 shadow-[0_8px_32px_rgba(20,17,16,0.06)] backdrop-blur-sm transition-transform duration-150 sm:h-40 sm:w-40"
          style={{ transform: `scale(${scale1})` }}
        />

        {/* Orbital dash ring */}
        <span
          className={`pointer-events-none absolute h-32 w-32 rounded-full border border-dashed sm:h-36 sm:w-36 ${
            state === "thinking"
              ? "animate-spin border-[#D97706]/65"
              : state === "speaking"
                ? "animate-spin border-[#0E7C90]/45"
                : state === "listening"
                  ? "border-[#D94E2A]/55"
                  : "border-[#C9A89B]/60"
          }`}
          style={{ animationDuration: state === "thinking" ? "3.2s" : "12s" }}
        />

        {/* Tactile 3D Orb Button */}
        <button
          type="button"
          onClick={onClick}
          disabled={state === "thinking"}
          aria-label={state === "listening" ? "Stop listening" : "Speak to NEXORA"}
          className="group relative z-10 flex h-24 w-24 items-center justify-center rounded-full text-white transition-transform duration-150 hover:scale-[1.04] active:scale-95 disabled:opacity-90 sm:h-[104px] sm:w-[104px]"
          style={{ background: coreGradient, boxShadow: coreShadow }}
        >
          {/* Specular top gloss */}
          <span className="pointer-events-none absolute inset-x-4 top-2 h-6 rounded-full bg-gradient-to-b from-white/40 to-transparent blur-[1px]" />
          {state === "listening" ? (
            <Square className="relative h-7 w-7 fill-current drop-shadow" />
          ) : state === "thinking" ? (
            <Sparkles className="relative h-8 w-8 animate-pulse drop-shadow" />
          ) : state === "speaking" ? (
            <Volume2 className="relative h-8 w-8 drop-shadow" />
          ) : (
            <Mic className="relative h-8 w-8 transition-transform group-hover:scale-110 drop-shadow" />
          )}
        </button>
      </div>

      {/* Smooth 24-bar centered waveform */}
      <div className="flex h-9 items-center justify-center gap-[3px]" aria-hidden="true">
        {bars.map((height, i) => (
          <span
            key={i}
            className={`w-[3px] rounded-full transition-all duration-75 ${
              state === "speaking"
                ? "bg-[#0E7C90]/85"
                : state === "listening"
                  ? "bg-[#D94E2A]"
                  : state === "thinking"
                    ? "bg-[#D97706]/80"
                    : "bg-[#D6B9AE]"
            }`}
            style={{ height: `${Math.min(36, Math.round(height))}px` }}
          />
        ))}
      </div>

      {/* Crisp live state pill */}
      <div className="inline-flex items-center gap-2 rounded-full border border-[#E6D5CC] bg-white/85 px-3.5 py-1 text-[11px] font-semibold text-[#473732] shadow-2xs backdrop-blur-sm">
        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
        <span>{statusText}</span>
      </div>
    </div>
  );
}
