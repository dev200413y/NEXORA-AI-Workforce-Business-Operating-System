"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Clock, Languages, Loader2, MapPin, PhoneCall, Store } from "lucide-react";

const TRANSLATE_LANGS = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "te-IN", label: "తెలుగు" },
  { code: "mr-IN", label: "मराठी" },
  { code: "bn-IN", label: "বাংলা" },
  { code: "gu-IN", label: "ગુજરાતી" },
];
import { formatInr } from "@/lib/api";
import type { StoreConfigData } from "@/lib/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

interface StoreProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit_price_inr: number;
  stock_qty: number;
  unit: string;
  in_stock: boolean;
  is_low_stock: boolean;
  recommended_reorder_qty: number;
  expiry_date: string | null;
  days_to_expiry: number | null;
  expiry_status: "none" | "ok" | "expiring_soon" | "expired" | string;
}

interface StorefrontData {
  shop_name: string;
  shop_slug: string;
  shop_hours: string;
  shop_phone: string | null;
  shop_city: string | null;
  workspace_type: string;
  is_demo: boolean;
  product_count: number;
  low_stock_count: number;
  expiring_count: number;
  store_config?: StoreConfigData | null;
  products: StoreProduct[];
}

export default function PublicStorefrontPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "kaveri-retail-demo";
  const [data, setData] = useState<StorefrontData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [langCode, setLangCode] = useState("en-IN");
  const [translating, setTranslating] = useState(false);
  const [translatedAlert, setTranslatedAlert] = useState<string | null>(null);
  const [translatedNames, setTranslatedNames] = useState<Record<string, string>>({});

  const handleTranslateStore = async (target: string) => {
    setLangCode(target);
    if (!data || target === "en-IN") {
      setTranslatedAlert(null);
      setTranslatedNames({});
      return;
    }
    setTranslating(true);
    try {
      const alertText =
        `Owner Alerts: ${data.low_stock_count} low-stock restock item(s) and ` +
        `${data.expiring_count} batch expiry or clearance item(s) flagged live.`;
      const productBatch = data.products.slice(0, 6).map((p) => p.name).join(" || ");
      const [alertRes, prodRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/voice/translate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: alertText,
            source_language_code: "en-IN",
            target_language_code: target,
          }),
        }),
        productBatch
          ? fetch(`${API_BASE}/api/v1/voice/translate`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                text: productBatch,
                source_language_code: "en-IN",
                target_language_code: target,
              }),
            })
          : Promise.resolve(null),
      ]);
      if (alertRes.ok) {
        const aj = (await alertRes.json()) as { translated_text?: string };
        if (aj.translated_text) setTranslatedAlert(aj.translated_text);
      }
      if (prodRes && prodRes.ok) {
        const pj = (await prodRes.json()) as { translated_text?: string };
        const parts = (pj.translated_text || "").split("||").map((s) => s.trim());
        const map: Record<string, string> = {};
        data.products.slice(0, 6).forEach((p, i) => {
          if (parts[i]) map[p.id] = parts[i];
        });
        setTranslatedNames(map);
      }
    } catch {
      // Keep original English text cleanly on transient error.
    } finally {
      setTranslating(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/storefront/${encodeURIComponent(slug)}`);
      if (!res.ok) throw new Error(`Shop '${slug}' not found.`);
      setData((await res.json()) as StorefrontData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load storefront.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF8F6] text-[#57423C]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#973311]" /> Loading storefront...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFF8F6] px-6 text-center text-[#241916]">
        <h1 className="text-2xl font-bold text-[#973311]">Storefront not found</h1>
        <p className="mt-2 text-sm text-[#57423C]">{error}</p>
        <Link href="/studio" className="mt-4 text-xs font-bold text-[#973311] hover:underline">
          ← Back to NEXORA Studio
        </Link>
      </div>
    );
  }

  const cfg = data.store_config;
  const primary = cfg?.primary_color || "#973311";
  const bg = cfg?.bg_color || "#FFF8F6";
  const accent = cfg?.accent_color || "#0E7C90";
  const waHref = data.shop_phone
    ? `https://wa.me/${data.shop_phone.replace(/[^0-9]/g, "")}`
    : null;

  return (
    <div
      className="min-h-screen text-[#241916]"
      style={{ backgroundColor: bg, fontFamily: "var(--font-pt-sans), sans-serif" }}
    >
      {cfg?.announcement && (
        <div
          className="px-4 py-1.5 text-center text-xs font-bold text-white"
          style={{ backgroundColor: accent }}
        >
          {cfg.announcement}
        </div>
      )}
      <header className="border-b border-black/10 bg-white/95 px-6 py-5 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: primary }}
            >
              <Store className="h-6 w-6" />
            </div>
            <div>
              <h1
                className="text-2xl font-bold tracking-tight text-[#241916]"
                style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
              >
                {data.shop_name}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[#57423C]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" style={{ color: primary }} /> {data.shop_hours}
                </span>
                {data.shop_city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" style={{ color: primary }} /> {data.shop_city}
                  </span>
                )}
                {data.shop_phone && (
                  <a
                    href={`tel:${data.shop_phone}`}
                    className="inline-flex items-center gap-1 font-bold hover:underline"
                    style={{ color: primary }}
                  >
                    <PhoneCall className="h-3.5 w-3.5" /> {data.shop_phone}
                  </a>
                )}
              </div>
            </div>
          </div>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-[#FFF1ED] px-4 py-1.5 text-xs font-bold"
            style={{ color: primary }}
          >
            <PhoneCall className="h-3.5 w-3.5" />
            Built with NEXORA + glm5.3
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-6 space-y-6">
        {cfg && (
          <section className="rounded-2xl border border-black/10 bg-white/90 p-6 shadow-xs">
            <span
              className="inline-block rounded-full px-3 py-0.5 text-[11px] font-bold text-white"
              style={{ backgroundColor: primary }}
            >
              {cfg.delivery_badge}
            </span>
            <h2
              className="mt-3 text-3xl font-extrabold tracking-tight text-[#141110]"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              {cfg.hero_headline}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[#57423C]">{cfg.tagline}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {waHref ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white"
                  style={{ backgroundColor: primary }}
                >
                  {cfg.cta_label}
                </a>
              ) : null}
              {cfg.highlights?.map((hl) => (
                <span
                  key={hl}
                  className="rounded-full border border-black/10 bg-black/[0.03] px-3 py-1 text-[11px] font-bold text-[#241916]"
                >
                  {hl}
                </span>
              ))}
            </div>
          </section>
        )}
        {/* 1-click Sarvam Mayura Translate bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DEC0B8] bg-white px-3.5 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#973311]">
            <Languages className="h-3.5 w-3.5" />
            {translating ? "Translating (Mayura)…" : "Read in your language:"}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {TRANSLATE_LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                disabled={translating}
                onClick={() => void handleTranslateStore(l.code)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                  langCode === l.code
                    ? "bg-[#973311] text-white"
                    : "border border-[#DEC0B8] bg-[#FFF8F6] text-[#57423C] hover:border-[#973311]/50"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        {(data.expiring_count > 0 || data.low_stock_count > 0) && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#9A5B13]/30 bg-[#FDEBD0]/50 px-4 py-3 text-xs text-[#6B3D08]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {translatedAlert || (
                <>
                  <strong>Owner Alerts:</strong> {data.low_stock_count} low-stock restock item(s) •{" "}
                  {data.expiring_count} batch expiry / clearance item(s) flagged live.
                </>
              )}
            </span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.products.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-xl border border-[#DEC0B8] bg-white p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="rounded-full bg-[#FFE9E4] px-2.5 py-0.5 text-[10px] font-bold text-[#7A4434]">
                    {p.category}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      !p.in_stock
                        ? "bg-[#FFDAD6] text-[#93000A]"
                        : p.is_low_stock
                          ? "bg-[#FDEBD0] text-[#6B3D08]"
                          : "bg-[#DDF3E4] text-[#0F472A]"
                    }`}
                  >
                    {!p.in_stock
                      ? "Out of stock"
                      : p.is_low_stock
                        ? `Low stock (${p.stock_qty} ${p.unit})`
                        : `${p.stock_qty} ${p.unit} in stock`}
                  </span>
                </div>

                {p.expiry_status === "expiring_soon" && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded bg-[#FDEBD0] px-2 py-0.5 text-[10px] font-bold text-[#6B3D08]">
                    Clearance Deal · expires in {p.days_to_expiry}d ({p.expiry_date})
                  </p>
                )}
                {p.expiry_status === "expired" && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded bg-[#FFDAD6] px-2 py-0.5 text-[10px] font-bold text-[#93000A]">
                    Expired ({p.expiry_date}) — remove from shelf
                  </p>
                )}

                <h2
                  className="mt-3 text-base font-bold text-[#241916]"
                  style={{ fontFamily: "var(--font-bricolage), var(--font-devanagari), sans-serif" }}
                >
                  {translatedNames[p.id] || p.name}
                </h2>
                <p
                  className="mt-1 text-[11px] text-[#8B716A]"
                  style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
                >
                  SKU: {p.sku}
                </p>
                {p.recommended_reorder_qty > 0 && (
                  <p className="mt-1 text-[11px] text-[#9A5B13]">
                    Suggested restock: +{p.recommended_reorder_qty} {p.unit}
                  </p>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-dashed border-[#DEC0B8] pt-3">
                <span className="text-lg font-bold text-[#973311]">
                  {formatInr(p.unit_price_inr)}
                </span>
                <span className="text-[11px] text-[#57423C]">Call to order</span>
              </div>
            </div>
          ))}
        </div>

        {cfg?.faqs && cfg.faqs.length > 0 && (
          <section className="rounded-2xl border border-black/10 bg-white/90 p-5">
            <h3
              className="text-base font-bold text-[#141110]"
              style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
            >
              Quick Questions
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {cfg.faqs.map((faq, idx) => (
                <div key={idx} className="rounded-xl border border-black/5 bg-black/[0.02] p-3 text-xs">
                  <p className="font-bold text-[#141110]">{faq.q}</p>
                  <p className="mt-1 text-[#57423C]">{faq.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
