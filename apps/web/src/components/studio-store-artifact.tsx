"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Globe, Sparkles } from "lucide-react";
import type { StoreConfigData } from "@/lib/types";

interface StudioStoreArtifactProps {
  config: StoreConfigData;
  storefrontPath: string;
}

export function StudioStoreArtifact({ config, storefrontPath }: StudioStoreArtifactProps) {
  return (
    <div
      className="mt-2 w-full max-w-md overflow-hidden rounded-2xl border border-[#DEC0B8] shadow-sm"
      style={{ backgroundColor: config.bg_color || "#FFF8F6" }}
    >
      {/* Mini Browser Chrome Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-black/10 bg-white/90 px-3 py-1.5 text-[10px]">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#241916]">
          <Globe className="h-3 w-3" style={{ color: config.primary_color }} />
          Live Storefront · {storefrontPath}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF3E4] px-2 py-0.5 font-bold text-[#0F472A]">
          <Sparkles className="h-2.5 w-2.5" /> {config.model_id}
        </span>
      </div>

      {/* Announcement strip */}
      {config.announcement && (
        <div
          className="px-3 py-1 text-center text-[10px] font-bold text-white"
          style={{ backgroundColor: config.accent_color || "#0E7C90" }}
        >
          {config.announcement}
        </div>
      )}

      {/* Hero Preview */}
      <div className="space-y-2.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
            style={{ backgroundColor: config.primary_color || "#2D6A4F" }}
          >
            {config.delivery_badge}
          </span>
          {config.store_name && (
            <span className="text-[11px] font-bold text-[#141110]">{config.store_name}</span>
          )}
        </div>
        <h3
          className="text-lg font-extrabold leading-tight text-[#141110]"
          style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
        >
          {config.hero_headline}
        </h3>
        <p className="text-xs leading-relaxed text-[#4F403B]">{config.tagline}</p>

        {config.showcase_products && config.showcase_products.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {config.showcase_products.slice(0, 4).map((p, i) => (
              <div
                key={`${p.name}-${i}`}
                className="rounded-lg border border-black/8 bg-white/90 px-2 py-1.5 text-[10px]"
              >
                <p className="truncate font-bold text-[#141110]">{p.name}</p>
                <p
                  className="font-semibold tabular-nums"
                  style={{ color: config.primary_color || "#2D6A4F", fontFamily: "system-ui, sans-serif" }}
                >
                  ₹{p.price_inr} · {p.unit}
                </p>
              </div>
            ))}
          </div>
        )}

        {config.highlights?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {config.highlights.slice(0, 3).map((hl) => (
              <span
                key={hl}
                className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white/85 px-2.5 py-0.5 text-[10px] font-bold text-[#241916]"
              >
                <CheckCircle2 className="h-2.5 w-2.5" style={{ color: config.primary_color }} />
                {hl}
              </span>
            ))}
          </div>
        )}

        {/* Palette Swatches + Live CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex items-center gap-1.5">
            {[config.primary_color, config.accent_color, config.bg_color].map((hex, i) => (
              <span
                key={`${hex}-${i}`}
                title={hex}
                className="h-4 w-4 rounded-full border border-black/15"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <Link
            href={storefrontPath}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-90"
            style={{ backgroundColor: config.primary_color || "#D94E2A" }}
          >
            Open Live Shop <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
