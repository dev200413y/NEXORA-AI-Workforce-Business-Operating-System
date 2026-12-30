"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Languages,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  PhoneCall,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import { formatInr } from "@/lib/api";
import type { StoreConfigData, StoreShowcaseProduct } from "@/lib/types";

const TRANSLATE_LANGS = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "te-IN", label: "తెలుగు" },
  { code: "mr-IN", label: "मराठी" },
  { code: "bn-IN", label: "বাংলা" },
  { code: "gu-IN", label: "ગુજરાતી" },
];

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

interface DisplayItem {
  key: string;
  name: string;
  category: string;
  price: number;
  unit: string;
  badge?: string | null;
  description?: string;
  subtitle?: string;
  inStock: boolean;
  lowStock?: boolean;
  expiryNote?: string;
  expired?: boolean;
}

interface CartLine {
  key: string;
  name: string;
  price: number;
  unit: string;
  qty: number;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(45,106,79,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return `rgba(45,106,79,${alpha})`;
  return `rgba(${r},${g},${b},${alpha})`;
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

  const [catalogMode, setCatalogMode] = useState<"showcase" | "live">("showcase");
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/storefront/${encodeURIComponent(slug)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Shop '${slug}' not found.`);
      const payload = (await res.json()) as StorefrontData;
      setData(payload);
      const hasShowcase = Boolean(payload.store_config?.showcase_products?.length);
      setCatalogMode(hasShowcase ? "showcase" : "live");
      setActiveCategory("All");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load storefront.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  // Live morph listener: when user updates store via voice overlay, refresh instantly!
  useEffect(() => {
    const onRefresh = () => {
      void load();
    };
    window.addEventListener("nexora:store-updated", onRefresh);
    return () => window.removeEventListener("nexora:store-updated", onRefresh);
  }, [load]);

  const cfg = data?.store_config ?? null;
  const primary = cfg?.primary_color || "#2D6A4F";
  const bg = cfg?.bg_color || "#F5F8F6";
  const accent = cfg?.accent_color || "#C97B2E";
  const displayShopName = cfg?.store_name || data?.shop_name || "NEXORA Store";
  const showcaseList: StoreShowcaseProduct[] = useMemo(
    () => cfg?.showcase_products || [],
    [cfg?.showcase_products]
  );

  const rawItems: DisplayItem[] = useMemo(() => {
    if (!data) return [];
    if (catalogMode === "showcase" && showcaseList.length > 0) {
      return showcaseList.map((s, i) => ({
        key: `sc-${i}-${s.name}`,
        name: s.name,
        category: s.category || "Featured",
        price: s.price_inr,
        unit: s.unit || "1 pc",
        badge: s.badge,
        description: s.description,
        inStock: true,
      }));
    }
    return data.products.map((p) => ({
      key: p.id,
      name: p.name,
      category: p.category,
      price: p.unit_price_inr,
      unit: p.unit,
      badge: !p.in_stock
        ? "Out of stock"
        : p.is_low_stock
          ? `Low (${p.stock_qty})`
          : `${p.stock_qty} in stock`,
      subtitle: `SKU: ${p.sku}`,
      inStock: p.in_stock,
      lowStock: p.is_low_stock,
      expiryNote:
        p.expiry_status === "expiring_soon"
          ? `Clearance · expires in ${p.days_to_expiry}d`
          : p.expiry_status === "expired"
            ? `Expired (${p.expiry_date})`
            : undefined,
      expired: p.expiry_status === "expired",
    }));
  }, [catalogMode, data, showcaseList]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    rawItems.forEach((it) => seen.add(it.category));
    return ["All", ...Array.from(seen)];
  }, [rawItems]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rawItems.filter((item) => {
      const catOk = activeCategory === "All" || item.category === activeCategory;
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [activeCategory, query, rawItems]);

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
      const productBatch = rawItems
        .slice(0, 8)
        .map((p) => p.name)
        .join(" || ");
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
        rawItems.slice(0, 8).forEach((p, i) => {
          if (parts[i]) map[p.key] = parts[i];
        });
        setTranslatedNames(map);
      }
    } catch {
      // Keep original text on transient translation error
    } finally {
      setTranslating(false);
    }
  };

  const addToCart = (item: DisplayItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === item.key);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { key: item.key, name: item.name, price: item.price, unit: item.unit, qty: 1 }];
    });
  };

  const changeQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const cartTotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const waPhone = (cfg?.whatsapp_number || data?.shop_phone || "").replace(/[^0-9]/g, "");
  const waOrderHref = useMemo(() => {
    const summary =
      cart.length > 0
        ? `Hi ${displayShopName}! I'd like to order:\n` +
          cart.map((c) => `- ${c.name} (${c.unit}) x${c.qty} = Rs ${c.price * c.qty}`).join("\n") +
          `\nTotal: Rs ${cartTotal}`
        : `Hi ${displayShopName}! I saw your storefront and would like to order.`;
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(summary)}`;
  }, [cart, cartTotal, displayShopName, waPhone]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F8F6] text-[#4A5550]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2D6A4F]" /> Loading storefront…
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

  return (
    <div
      className="min-h-screen text-[#141816]"
      style={{
        backgroundColor: bg,
        fontFamily: "system-ui, -apple-system, 'Segoe UI', var(--font-pt-sans), sans-serif",
      }}
    >
      {/* Top Announcement Bar */}
      {cfg?.announcement && (
        <div
          className="px-4 py-2 text-center text-xs font-semibold tracking-wide text-white"
          style={{ backgroundColor: accent }}
        >
          {cfg.announcement}
        </div>
      )}

      {/* Sticky Brand Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: "rgba(255,255,255,0.88)",
          borderColor: hexToRgba(primary, 0.14),
        }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: primary }}
            >
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1
                className="truncate text-lg font-extrabold tracking-tight text-[#111513] sm:text-xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                {displayShopName}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#52605A]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" style={{ color: primary }} /> {data.shop_hours}
                </span>
                {data.shop_city && (
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    <MapPin className="h-3 w-3" style={{ color: primary }} /> {data.shop_city}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/studio"
              className="hidden items-center gap-1 rounded-full border bg-white px-3 py-1.5 text-[11px] font-semibold sm:inline-flex"
              style={{ borderColor: hexToRgba(primary, 0.25), color: primary }}
            >
              <ArrowLeft className="h-3 w-3" /> Edit by Voice
            </Link>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
              style={{ backgroundColor: primary }}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Bag</span>
              {cartCount > 0 && (
                <span
                  className="rounded-full bg-white px-1.5 py-0.2 text-[10px] font-extrabold tabular-nums"
                  style={{ color: primary }}
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Rich Gradient Hero Section */}
        <section
          className="relative overflow-hidden rounded-3xl p-6 text-white shadow-lg sm:p-10"
          style={{
            background: `linear-gradient(135deg, ${primary} 0%, ${hexToRgba(primary, 0.86)} 58%, ${accent} 100%)`,
          }}
        >
          <div className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-black/10 blur-2xl" />

          <div className="relative z-10 grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-center">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold backdrop-blur-sm">
                  <Sparkles className="h-3 w-3" /> {cfg?.delivery_badge || "Same-day local delivery"}
                </span>
                {cfg?.model_id && (
                  <span className="rounded-full bg-black/20 px-2.5 py-1 text-[10px] font-medium text-white/90">
                    Designed by Sarvam {cfg.model_id}
                  </span>
                )}
              </div>
              <h2
                className="text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                {cfg?.hero_headline || displayShopName}
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">
                {cfg?.tagline || "Fresh verified stock ready for fast phone and WhatsApp orders."}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={waOrderHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold shadow-md transition hover:scale-[1.02]"
                  style={{ color: primary }}
                >
                  <MessageCircle className="h-4 w-4" />
                  {cfg?.cta_label || "Order on WhatsApp"}
                </a>
                {data.shop_phone && (
                  <a
                    href={`tel:${data.shop_phone}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/10 px-4 py-2.5 text-xs font-bold backdrop-blur-sm hover:bg-white/20"
                  >
                    <PhoneCall className="h-3.5 w-3.5" /> Call Store
                  </a>
                )}
              </div>
            </div>

            {/* Trust Highlights Panel */}
            <div className="grid gap-2.5 rounded-2xl border border-white/20 bg-white/12 p-4 backdrop-blur-md">
              {(cfg?.highlights?.length
                ? cfg.highlights
                : ["Genuine MRP & fresh stock", "Fast doorstep delivery", "Direct WhatsApp support"]
              ).map((hl) => (
                <div
                  key={hl}
                  className="flex items-center gap-2.5 rounded-xl bg-white/12 px-3 py-2 text-xs font-semibold"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[#141816]">
                    <Check className="h-3 w-3" style={{ color: primary }} />
                  </span>
                  <span>{hl}</span>
                </div>
              ))}
              <div className="mt-1 flex items-center justify-between border-t border-white/20 pt-2.5 text-[11px] text-white/85">
                <span>{rawItems.length} items ready</span>
                <span>{categories.length - 1} categories</span>
              </div>
            </div>
          </div>
        </section>

        {/* Controls Bar: Search + Catalog Source Toggle + Sarvam Mayura Translate */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex min-w-[220px] flex-1 items-center gap-2 rounded-full border bg-white px-4 py-2 shadow-xs"
              style={{ borderColor: hexToRgba(primary, 0.2) }}
            >
              <Search className="h-4 w-4 text-[#64746E]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${displayShopName}…`}
                className="w-full bg-transparent text-sm text-[#141816] outline-none placeholder:text-[#84928C]"
              />
            </div>

            {showcaseList.length > 0 && (
              <div
                className="inline-flex rounded-full border bg-white p-1 text-[11px] font-bold"
                style={{ borderColor: hexToRgba(primary, 0.2) }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setCatalogMode("showcase");
                    setActiveCategory("All");
                  }}
                  className="rounded-full px-3 py-1 transition"
                  style={
                    catalogMode === "showcase"
                      ? { backgroundColor: primary, color: "#fff" }
                      : { color: "#4A5852" }
                  }
                >
                  Store Showcase
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogMode("live");
                    setActiveCategory("All");
                  }}
                  className="rounded-full px-3 py-1 transition"
                  style={
                    catalogMode === "live"
                      ? { backgroundColor: primary, color: "#fff" }
                      : { color: "#4A5852" }
                  }
                >
                  Live Counter Stock ({data.products.length})
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className="rounded-full border px-3.5 py-1 text-xs font-semibold transition"
                    style={
                      active
                        ? { backgroundColor: primary, borderColor: primary, color: "#fff" }
                        : {
                            backgroundColor: "#fff",
                            borderColor: hexToRgba(primary, 0.2),
                            color: "#2C3732",
                          }
                    }
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* 1-Click Sarvam Mayura Translate */}
            <div
              className="flex flex-wrap items-center gap-1.5 rounded-full border bg-white px-3 py-1.5"
              style={{ borderColor: hexToRgba(primary, 0.16) }}
            >
              <Languages className="h-3.5 w-3.5" style={{ color: primary }} />
              {translating && (
                <span className="text-[10px] font-bold" style={{ color: primary }}>
                  Translating…
                </span>
              )}
              {TRANSLATE_LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  disabled={translating}
                  onClick={() => void handleTranslateStore(l.code)}
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold transition"
                  style={
                    langCode === l.code
                      ? { backgroundColor: primary, color: "#fff" }
                      : { color: "#4A5852" }
                  }
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Owner Inventory Alert (Only shown on Live Counter Stock view) */}
        {catalogMode === "live" && (data.expiring_count > 0 || data.low_stock_count > 0) && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              {translatedAlert || (
                <>
                  <strong>Live Counter Alerts:</strong> {data.low_stock_count} low-stock item(s) ·{" "}
                  {data.expiring_count} batch expiry item(s).
                </>
              )}
            </span>
          </div>
        )}

        {/* Honest Preview Notice on Showcase Mode */}
        {catalogMode === "showcase" && showcaseList.length > 0 && (
          <p className="text-[11px] font-medium text-[#55635D]">
            Showing AI-designed showcase catalog matching <strong>{displayShopName}</strong>. Switch
            to <strong>Live Counter Stock</strong> above to inspect raw workspace inventory SKUs.
          </p>
        )}

        {/* Rich Responsive Product Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => {
            const inCart = cart.find((c) => c.key === item.key);
            return (
              <article
                key={item.key}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                style={{ borderColor: hexToRgba(primary, 0.14) }}
              >
                {/* Tinted visual card header */}
                <div
                  className="flex items-start justify-between gap-2 px-4 py-3.5"
                  style={{
                    background: `linear-gradient(120deg, ${hexToRgba(primary, 0.1)} 0%, ${hexToRgba(accent, 0.08)} 100%)`,
                  }}
                >
                  <span
                    className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold shadow-2xs"
                    style={{ color: primary }}
                  >
                    {item.category}
                  </span>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        !item.inStock
                          ? "bg-red-100 text-red-800"
                          : item.lowStock
                            ? "bg-amber-100 text-amber-800"
                            : "bg-white/85 text-[#1E2924]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3
                      className="text-base font-bold leading-snug text-[#111513]"
                      style={{
                        fontFamily: "var(--font-bricolage), var(--font-devanagari), system-ui, sans-serif",
                      }}
                    >
                      {translatedNames[item.key] || item.name}
                    </h3>
                    <p className="mt-1 text-[11px] font-semibold text-[#64746E]">{item.unit}</p>
                    {item.description && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4C5B55]">
                        {item.description}
                      </p>
                    )}
                    {item.subtitle && (
                      <p className="mt-1 font-mono text-[10px] text-[#7A8882]">{item.subtitle}</p>
                    )}
                    {item.expiryNote && (
                      <p
                        className={`mt-2 inline-block rounded px-2 py-0.5 text-[10px] font-bold ${
                          item.expired
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {item.expiryNote}
                      </p>
                    )}
                  </div>

                  <div
                    className="mt-4 flex items-center justify-between border-t border-dashed pt-3"
                    style={{ borderColor: hexToRgba(primary, 0.2) }}
                  >
                    <span
                      className="text-lg font-extrabold tabular-nums"
                      style={{
                        color: primary,
                        fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
                      }}
                    >
                      {formatInr(item.price)}
                    </span>

                    {!item.inStock ? (
                      <span className="text-[11px] font-semibold text-red-700">Restocking</span>
                    ) : inCart ? (
                      <div
                        className="inline-flex items-center gap-2 rounded-full px-2 py-1 text-white"
                        style={{ backgroundColor: primary }}
                      >
                        <button
                          type="button"
                          onClick={() => changeQty(item.key, -1)}
                          aria-label="Decrease quantity"
                          className="p-0.5"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-4 text-center text-xs font-bold tabular-nums">
                          {inCart.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => changeQty(item.key, 1)}
                          aria-label="Increase quantity"
                          className="p-0.5"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(item)}
                        className="inline-flex items-center gap-1 rounded-full border px-3.5 py-1 text-xs font-bold transition hover:text-white"
                        style={{
                          borderColor: primary,
                          color: primary,
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = primary;
                          e.currentTarget.style.color = "#fff";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = "transparent";
                          e.currentTarget.style.color = primary;
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* FAQs */}
        {cfg?.faqs && cfg.faqs.length > 0 && (
          <section
            className="rounded-3xl border bg-white p-6"
            style={{ borderColor: hexToRgba(primary, 0.14) }}
          >
            <h3
              className="text-lg font-extrabold text-[#111513]"
              style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
            >
              Frequently Asked Questions
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {cfg.faqs.map((faq, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl p-4 text-xs"
                  style={{ backgroundColor: hexToRgba(primary, 0.05) }}
                >
                  <p className="font-bold text-[#111513]">{faq.q}</p>
                  <p className="mt-1 leading-relaxed text-[#4C5B55]">{faq.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Slide-Over WhatsApp Order Bag */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-sm flex-col bg-white shadow-2xl">
            <div
              className="flex items-center justify-between border-b px-5 py-4"
              style={{ borderColor: hexToRgba(primary, 0.16) }}
            >
              <div>
                <h2 className="text-base font-extrabold text-[#111513]">Your Order Bag</h2>
                <p className="text-[11px] text-[#5B6963]">{displayShopName}</p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close order bag"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 text-[#111513]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {cart.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#64746E]">
                  Your bag is empty — tap <strong>+ Add</strong> on any product.
                </p>
              ) : (
                cart.map((line) => (
                  <div
                    key={line.key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-black/10 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#111513]">{line.name}</p>
                      <p className="text-[11px] text-[#64746E] tabular-nums">
                        {formatInr(line.price)} / {line.unit}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => changeQty(line.key, -1)}
                        aria-label={`Remove one ${line.name}`}
                        className="rounded-full border border-black/15 p-1"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-4 text-center font-bold tabular-nums">{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => changeQty(line.key, 1)}
                        aria-label={`Add one ${line.name}`}
                        className="rounded-full border border-black/15 p-1"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 border-t border-black/10 p-5">
              <div className="flex items-center justify-between text-sm font-extrabold">
                <span>Total</span>
                <span style={{ color: primary }} className="tabular-nums">
                  {formatInr(cartTotal)}
                </span>
              </div>
              <a
                href={waOrderHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95"
                style={{ backgroundColor: primary }}
              >
                <MessageCircle className="h-4 w-4" /> Send Order on WhatsApp
              </a>
              <p className="text-center text-[10px] text-[#64746E]">
                Pre-filled WhatsApp order draft — review & press Send yourself.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
