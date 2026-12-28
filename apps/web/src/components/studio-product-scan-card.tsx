"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Loader2, PackagePlus, ShieldAlert } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";

export interface ScannedProductDraft {
  model: string;
  name: string | null;
  brand: string | null;
  category: string | null;
  mrp_inr: number | null;
  unit: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  batch_no: string | null;
  confidence_note: string;
  latency_ms: number;
}

export function StudioProductScanCard({
  scan,
  previewUrl,
  shopSlug,
  onSaved,
}: {
  scan: ScannedProductDraft;
  previewUrl?: string;
  shopSlug: string;
  onSaved: (savedName: string, sku: string) => void;
}) {
  const [name, setName] = useState(scan.name || "");
  const [category, setCategory] = useState(scan.category || "Store Item");
  const [price, setPrice] = useState(scan.mrp_inr != null ? String(scan.mrp_inr) : "");
  const [stockQty, setStockQty] = useState("10");
  const [unit, setUnit] = useState(scan.unit || "pcs");
  const [mfgDate, setMfgDate] = useState(scan.mfg_date || "");
  const [expiryDate, setExpiryDate] = useState(scan.expiry_date || "");
  const [batchNo, setBatchNo] = useState(scan.batch_no || "");
  const [saving, setSaving] = useState(false);
  const [savedSku, setSavedSku] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Please enter a product name before saving.");
      return;
    }
    const priceNum = Number(price || 0);
    if (Number.isNaN(priceNum) || priceNum < 0) {
      setError("Enter a valid MRP / price.");
      return;
    }
    setSaving(true);
    setError(null);
    const code = name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 6) || "ITEM";
    const sku = `CAM-${code}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    try {
      await apiRequest("/api/v1/inventory/products", {
        method: "POST",
        body: JSON.stringify({
          sku,
          name: name.trim(),
          category: category.trim() || "Store Item",
          unit_price_inr: priceNum,
          stock_qty: Math.max(0, parseInt(stockQty || "0", 10) || 0),
          reorder_level: 5,
          unit: unit.trim() || "pcs",
          supplier_name: scan.brand ? `${scan.brand} (Camera Scan)` : "Camera Scan (gemma4)",
          mfg_date: mfgDate.trim() || null,
          expiry_date: expiryDate.trim() || null,
          batch_no: batchNo.trim() || null,
        }),
      });
      setSavedSku(sku);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("nexora:inventory-updated"));
      }
      onSaved(name.trim(), sku);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 w-full max-w-sm rounded-2xl border border-[#DEC0B8] bg-[#FFF8F6] p-3 text-xs text-[#241916] shadow-xs">
      <div className="flex items-start gap-2.5">
        {previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt="Scanned product packet"
            className="h-14 w-14 shrink-0 rounded-lg border border-[#DEC0B8] object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-[#DDF3E4] px-2 py-0.5 text-[10px] font-bold text-[#0F472A]">
              Sarvam {scan.model}
            </span>
            {scan.latency_ms > 0 && (
              <span
                className="text-[10px] text-[#8B716A]"
                style={{ fontFamily: "var(--font-red-hat-mono), monospace" }}
              >
                {scan.latency_ms} ms
              </span>
            )}
          </div>
          <p className="mt-1 flex items-start gap-1 text-[10px] text-[#6B3D08]">
            <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
            <span>{scan.confidence_note}</span>
          </p>
        </div>
      </div>

      {savedSku ? (
        <div className="mt-3 space-y-2 rounded-xl border border-[#1B6E43]/30 bg-[#DDF3E4]/70 p-2.5 text-[#0F472A]">
          <p className="flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="h-4 w-4" /> Saved to Products DB! ({savedSku})
          </p>
          <div className="flex flex-wrap gap-3 text-[11px] font-bold">
            <Link href="/inventory" className="inline-flex items-center gap-0.5 underline">
              View in Products <ArrowUpRight className="h-3 w-3" />
            </Link>
            <Link href={`/store/${shopSlug}`} className="inline-flex items-center gap-0.5 underline">
              Open Live Shop <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Product name"
            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-2.5 py-1.5 text-xs font-bold outline-none focus:border-[#973311]"
          />
          <div className="grid grid-cols-3 gap-1.5">
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              type="number"
              min="0"
              step="0.5"
              placeholder="MRP ₹"
              className="rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] outline-none focus:border-[#973311]"
            />
            <input
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              type="number"
              min="0"
              placeholder="Qty"
              className="rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] outline-none focus:border-[#973311]"
            />
            <input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Unit"
              className="rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] outline-none focus:border-[#973311]"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] outline-none focus:border-[#973311]"
            />
            <input
              value={batchNo}
              onChange={(e) => setBatchNo(e.target.value)}
              placeholder="Batch no."
              className="rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] outline-none focus:border-[#973311]"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-[#8B716A]">MFD</span>
              <input
                value={mfgDate}
                onChange={(e) => setMfgDate(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="w-full rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] outline-none focus:border-[#973311]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-[#8B716A]">Expiry</span>
              <input
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="w-full rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[11px] outline-none focus:border-[#973311]"
              />
            </label>
          </div>
          {error && <p className="text-[11px] font-bold text-[#93000A]">{error}</p>}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#973311] px-3 py-2 text-xs font-bold text-white hover:bg-[#B84A27] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PackagePlus className="h-3.5 w-3.5" />
            )}
            Save to Products &amp; Live Shop
          </button>
        </div>
      )}
    </div>
  );
}
