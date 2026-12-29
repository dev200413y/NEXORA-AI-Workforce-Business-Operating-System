"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  FileSpreadsheet,
  Loader2,
  Presentation,
  Sparkles,
  Volume2,
} from "lucide-react";
import { apiRequest, ApiError, formatInr, getStoredToken } from "@/lib/api";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

const SOUNDBOX_LANGS = [
  { code: "hi-IN", label: "हिन्दी" },
  { code: "en-IN", label: "English" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "te-IN", label: "తెలుగు" },
  { code: "mr-IN", label: "मराठी" },
  { code: "bn-IN", label: "বাংলা" },
  { code: "gu-IN", label: "ગુજરાતી" },
];

interface ChartSeriesItem {
  label: string;
  value_inr: number;
  color?: string;
  qty?: number;
}

interface ChartsPayload {
  workspace_name: string;
  sales_series: ChartSeriesItem[];
  khata_series: ChartSeriesItem[];
  inventory_by_category: ChartSeriesItem[];
  counts: {
    invoices: number;
    products: number;
    low_stock: number;
    khata_entries: number;
  };
}

export function VyaparCookbookPanel() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [charts, setCharts] = useState<ChartsPayload | null>(null);
  const [loadingCharts, setLoadingCharts] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Indic Soundbox AI state
  const [sbLang, setSbLang] = useState("hi-IN");
  const [sbAmount, setSbAmount] = useState("500");
  const [sbParty, setSbParty] = useState("Ramesh Ji");
  const [sbQuestion, setSbQuestion] = useState("Aaj ki sale aur growth tip batao");
  const [sbBusy, setSbBusy] = useState(false);
  const [sbLastText, setSbLastText] = useState<string | null>(null);

  // PPTX Presentation Architect state
  const [deckTopic, setDeckTopic] = useState(
    "NEXORA Voice AI Workforce — Scaling Indian Retail & Startups"
  );
  const [deckLang, setDeckLang] = useState("en-IN");
  const [slideCount, setSlideCount] = useState(5);
  const [deckBusy, setDeckBusy] = useState(false);
  const [deckStatus, setDeckStatus] = useState<string | null>(null);

  // Excel download state
  const [xlsxBusy, setXlsxBusy] = useState(false);

  const loadCharts = useCallback(async () => {
    setLoadingCharts(true);
    try {
      const data = await apiRequest<ChartsPayload>("/api/v1/toolkit/charts");
      setCharts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load live charts.");
    } finally {
      setLoadingCharts(false);
    }
  }, []);

  useEffect(() => {
    void loadCharts();
  }, [loadCharts]);

  const speakText = (text: string, langCode: string) => {
    const el = audioRef.current;
    if (!el || !text.trim()) return;
    const params = new URLSearchParams({
      text,
      language_code: langCode,
      speaker: "simran_enhi_customer",
    });
    el.src = `${API_BASE}/api/v1/voice/stream-tts?${params.toString()}`;
    void el.play().catch(() => {});
  };

  const announcePayment = () => {
    const amt = sbAmount.trim() || "500";
    const who = sbParty.trim() || "Customer";
    const msg =
      sbLang === "hi-IN"
        ? `नेक्सोरा साउंडबॉक्स: ${who} से ${amt} रुपये प्राप्त हुए!`
        : `NEXORA Soundbox: Received ₹${amt} from ${who}!`;
    setSbLastText(msg);
    speakText(msg, sbLang);
  };

  const fetchSoundboxInsight = async () => {
    setSbBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ announcement: string; model_id: string }>(
        "/api/v1/toolkit/soundbox/insights",
        {
          method: "POST",
          body: JSON.stringify({ language_code: sbLang, question: sbQuestion }),
        }
      );
      setSbLastText(res.announcement);
      speakText(res.announcement, sbLang);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Soundbox insight failed.");
    } finally {
      setSbBusy(false);
    }
  };

  const downloadWorkbook = async () => {
    setXlsxBusy(true);
    setError(null);
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/toolkit/workbook.xlsx`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Excel export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "nexora-business-workbook.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export workbook.");
    } finally {
      setXlsxBusy(false);
    }
  };

  const generateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deckTopic.trim()) return;
    setDeckBusy(true);
    setDeckStatus(null);
    setError(null);
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/toolkit/deck.pptx`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          topic: deckTopic.trim(),
          language_code: deckLang,
          slide_count: slideCount,
        }),
      });
      if (!res.ok) throw new Error("PPTX generation failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "nexora-pitch-deck.pptx";
      a.click();
      URL.revokeObjectURL(url);
      setDeckStatus(`Downloaded ${slideCount}-slide deck successfully!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deck download failed.");
    } finally {
      setDeckBusy(false);
    }
  };

  const maxSales = Math.max(1, ...(charts?.sales_series.map((s) => s.value_inr) || [1]));
  const maxCat = Math.max(1, ...(charts?.inventory_by_category.map((s) => s.value_inr) || [1]));

  return (
    <div className="space-y-6">
      <audio ref={audioRef} className="hidden" />

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 1. Merchant Indic Soundbox AI (Paytm/PhonePe style!) */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
              <Volume2 className="h-3.5 w-3.5" /> Indic Soundbox AI (Bulbul v4-flash)
            </p>
            <h2 className="text-lg font-bold">Payment Alerts &amp; Spoken Growth Insights</h2>
          </div>
          <select
            aria-label="Soundbox language"
            value={sbLang}
            onChange={(e) => setSbLang(e.target.value)}
            className="rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-bold"
          >
            {SOUNDBOX_LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3.5 space-y-2.5">
            <p className="text-xs font-bold">Payment Chime Simulator</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={sbAmount}
                onChange={(e) => setSbAmount(e.target.value)}
                placeholder="Amount (INR)"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
              />
              <input
                value={sbParty}
                onChange={(e) => setSbParty(e.target.value)}
                placeholder="Customer name"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={announcePayment}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#1E9E5A] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
            >
              <Volume2 className="h-3.5 w-3.5" /> Play Soundbox Announcement
            </button>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3.5 space-y-2.5">
            <p className="text-xs font-bold">Ask Soundbox (Live DB Growth Tip)</p>
            <input
              value={sbQuestion}
              onChange={(e) => setSbQuestion(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={sbBusy}
              onClick={() => void fetchSoundboxInsight()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
            >
              {sbBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Speak Live Growth Insight
            </button>
          </div>
        </div>

        {sbLastText && (
          <div className="rounded-xl border border-[var(--primary)]/25 bg-[var(--primary)]/10 px-4 py-2.5 text-xs font-semibold">
            {sbLastText}
          </div>
        )}
      </section>

      {/* 2. Safe JSON Live Charts + 4-Sheet Excel Workbook Download */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0E7C90]">
              <BarChart3 className="h-3.5 w-3.5" /> Safe Live Charts &amp; Excel
            </p>
            <h2 className="text-lg font-bold">Sales, GST &amp; Inventory Analytics</h2>
          </div>
          <button
            type="button"
            disabled={xlsxBusy}
            onClick={() => void downloadWorkbook()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1F6A47] px-4 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60"
          >
            {xlsxBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            Download 4-Sheet Excel (.xlsx)
          </button>
        </div>

        {loadingCharts || !charts ? (
          <p className="text-xs text-[var(--muted)]">Loading validated chart metrics…</p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[var(--muted)]">Sales &amp; GST Breakdown</p>
              {charts.sales_series.map((s) => (
                <div key={s.label} className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{s.label}</span>
                    <span className="tabular-nums">{formatInr(s.value_inr)}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--canvas)]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(3, Math.round((s.value_inr / maxSales) * 100))}%`,
                        backgroundColor: s.color || "#0E7C90",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[var(--muted)]">Inventory Value by Category</p>
              {charts.inventory_by_category.map((c) => (
                <div key={c.label} className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>
                      {c.label} <span className="text-[var(--muted)]">({c.qty} units)</span>
                    </span>
                    <span className="tabular-nums">{formatInr(c.value_inr)}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--canvas)]">
                    <div
                      className="h-full rounded-full bg-[#C7441B] transition-all"
                      style={{
                        width: `${Math.max(4, Math.round((c.value_inr / maxCat) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3. AI Presentation Architect (Voice/Topic -> Downloadable .pptx) */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9A5B13]">
            <Presentation className="h-3.5 w-3.5" /> AI Presentation Architect
          </p>
          <h2 className="text-lg font-bold">Generate Downloadable Multilingual .pptx Deck</h2>
          <p className="text-xs text-[var(--muted)]">
            Uses Sarvam-105B + Mayura translation + python-pptx to build a 16:9 slide deck with
            speaker notes &amp; real workspace metrics.
          </p>
        </div>

        <form onSubmit={generateDeck} className="space-y-3 text-xs">
          <input
            value={deckTopic}
            onChange={(e) => setDeckTopic(e.target.value)}
            placeholder="Pitch deck topic (e.g. Organic Kirana expansion plan)"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={deckLang}
              onChange={(e) => setDeckLang(e.target.value)}
              className="rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 font-bold"
            >
              {SOUNDBOX_LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <select
              value={slideCount}
              onChange={(e) => setSlideCount(Number(e.target.value))}
              className="rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 font-bold"
            >
              {[4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} slides
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={deckBusy}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141110] px-5 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60"
            >
              {deckBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Presentation className="h-3.5 w-3.5" />
              )}
              Generate &amp; Download .pptx
            </button>
          </div>
          {deckStatus && (
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{deckStatus}</p>
          )}
        </form>
      </section>
    </div>
  );
}
