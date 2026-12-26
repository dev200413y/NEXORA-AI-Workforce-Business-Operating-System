"use client";

import React, { useEffect, useState } from "react";
import { Mic, Square, Sparkles, Volume2 } from "lucide-react";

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
    }, 60);
    return () => window.clearInterval(id);
  }, []);

  const scale1 =
    state === "listening"
      ? 1 + level * 0.42 + Math.sin(phase / 8) * 0.05
      : state === "speaking"
        ? 1.06 + Math.sin(phase / 5) * 0.1
        : state === "thinking"
          ? 1.04 + Math.sin(phase / 6) * 0.04
          : 1 + Math.sin(phase / 18) * 0.035;

  const scale2 =
    state === "listening"
      ? 1.18 + level * 0.58 + Math.cos(phase / 10) * 0.06
      : state === "speaking"
        ? 1.2 + Math.cos(phase / 6) * 0.12
        : state === "thinking"
          ? 1.18
          : 1.14 + Math.sin(phase / 20) * 0.04;

  const bars = Array.from({ length: 18 }, (_, idx) => {
    const wave = Math.abs(Math.sin((phase + idx * 24) * (Math.PI / 180)));
    if (state === "listening") return 10 + (level * 34 + wave * 18);
    if (state === "speaking") return 10 + wave * 28;
    if (state === "thinking") return 8 + wave * 14;
    return 6 + wave * 5;
  });

  const coreColor =
    state === "speaking"
      ? "bg-[#005C7A] shadow-[0_12px_40px_-8px_rgba(0,92,122,0.55)]"
      : state === "listening"
        ? "bg-[#B84A27] shadow-[0_14px_45px_-6px_rgba(184,74,39,0.65)]"
        : state === "thinking"
          ? "bg-[#884F3E] shadow-[0_12px_36px_-8px_rgba(136,79,62,0.5)]"
          : "bg-[#973311] hover:bg-[#B84A27] shadow-[0_12px_36px_-10px_rgba(151,51,17,0.5)]";

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative flex h-44 w-44 items-center justify-center">
        {/* Outer acoustic ripple ring */}
        <span
          className="pointer-events-none absolute h-36 w-36 rounded-full border border-[#B84A27]/25 transition-transform duration-100"
          style={{
            transform: `scale(${scale2})`,
            background:
              state === "speaking"
                ? "radial-gradient(circle, rgba(0,92,122,0.12) 0%, transparent 72%)"
                : "radial-gradient(circle, rgba(184,74,39,0.14) 0%, transparent 72%)",
          }}
        />
        {/* Rotating orbital arc when thinking */}
        <span
          className={`pointer-events-none absolute h-32 w-32 rounded-full border-2 border-dashed ${
            state === "thinking"
              ? "animate-spin border-[#005C7A]/60"
              : state === "listening"
                ? "border-[#B84A27]/45"
                : "border-[#DEC0B8]/70"
          }`}
          style={{
            transform: state === "thinking" ? undefined : `scale(${scale1})`,
            animationDuration: "5s",
          }}
        />
        {/* Tactile primary orb button */}
        <button
          type="button"
          onClick={onClick}
          disabled={state === "thinking"}
          aria-label={state === "listening" ? "Stop listening" : "Speak to NEXORA"}
          className={`relative z-10 flex h-24 w-24 items-center justify-center rounded-full text-[#FFF8F6] transition-all duration-150 active:scale-95 disabled:opacity-80 ${coreColor}`}
        >
          {state === "listening" ? (
            <Square className="h-7 w-7 fill-current" />
          ) : state === "thinking" ? (
            <Sparkles className="h-8 w-8 animate-pulse" />
          ) : state === "speaking" ? (
            <Volume2 className="h-8 w-8" />
          ) : (
            <Mic className="h-8 w-8" />
          )}
        </button>
      </div>

      {/* Live audio-reactive waveform ribbon */}
      <div className="flex h-10 items-center justify-center gap-1" aria-hidden="true">
        {bars.map((height, i) => (
          <span
            key={i}
            className={`w-1 rounded-full transition-all duration-75 ${
              state === "speaking"
                ? "bg-[#005C7A]/80"
                : state === "listening"
                  ? "bg-[#B84A27]"
                  : state === "thinking"
                    ? "bg-[#884F3E]/70"
                    : "bg-[#DEC0B8]"
            }`}
            style={{ height: `${Math.min(40, Math.round(height))}px` }}
          />
        ))}
      </div>

      <p className="text-center text-xs font-medium tracking-wide text-[#57423C]">
        {state === "listening"
          ? heardSpeech
            ? "Hearing you… pause briefly to send"
            : "Mic live — speak anytime"
          : state === "thinking"
            ? "Got it…"
            : state === "speaking"
              ? "Speaking — just talk or tap to interrupt"
              : "Tap once for hands-free Live Call"}
      </p>
    </div>
  );
}
