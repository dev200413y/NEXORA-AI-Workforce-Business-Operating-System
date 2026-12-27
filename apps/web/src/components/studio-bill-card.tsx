"use client";

import React, { useState } from "react";
import { CheckCircle2, FileText, Loader2, PackagePlus, Printer } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";

export interface BillLineItem {
  name?: string;
  description?: string;
  qty?: number;
  quantity?: number;
  rate_inr?: number | null;
  unit_price_inr?: number | null;
  total_inr?: number | null;
}

export interface StudioBillData {
  supplier?: string | null;
  customer_name?: string | null;
  invoice_no?: string | null;
  date?: string | null;
  tax_rate_pct?: number | null;
  subtotal_inr?: number | null;
  tax_inr?: number | null;
  total_inr?: number | null;
  notes?: string | null;
  items: BillLineItem[];
}

interface StudioBillCardProps {
  mode: "scanned" | "draft";
  data: StudioBillData;
  onSaved?: (invoiceNo: string, totalInr: number) => void;
}

export function StudioBillCard({ mode, data, onSaved }: StudioBillCardProps) {
  const [customer, setCustomer] = useState(
    data.customer_name || data.supplier || "Walk-in Customer"
  );
  const [taxRate, setTaxRate] = useState(
    typeof data.tax_rate_pct === "number" ? data.tax_rate_pct : mode === "scanned" ? 0 : 18
  );
  const [saving, setSaving] = useState(false);
  const [savedNo, setSavedNo] = useState<string | null>(null);
  const [stockAdded, setStockAdded] = useState<string | null>(null);
  const [addingStock, setAddingStock] = useState(false);
  const [discountPct, setDiscountPct] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const normalized = (data.items || []).map((it) => {
    const label = (it.name || it.description || "Item").trim();
    const qty = Math.max(1, Number(it.qty ?? it.quantity ?? 1) || 1);
    const rate = Number(it.rate_inr ?? it.unit_price_inr ?? 0) || 0;
    const lineTotal =
      typeof it.total_inr === "number" && it.total_inr > 0 ? it.total_inr : qty * rate;
    return { label, qty, rate, lineTotal };
  });

  const computedSub = normalized.reduce((acc, row) => acc + row.lineTotal, 0);
  const rawSubtotal =
    typeof data.subtotal_inr === "number" && data.subtotal_inr > 0
      ? data.subtotal_inr
      : computedSub;
  const discountInr = Math.round(((rawSubtotal * discountPct) / 100) * 100) / 100;
  const subtotal = Math.max(0, rawSubtotal - discountInr);
  const taxInr =
    typeof data.tax_inr === "number" && data.tax_inr > 0 && discountPct === 0
      ? data.tax_inr
      : Math.round(((subtotal * taxRate) / 100) * 100) / 100;
  const halfTax = Math.round((taxInr / 2) * 100) / 100;
  const grandTotal =
    typeof data.total_inr === "number" && data.total_inr > 0 && discountPct === 0
      ? data.total_inr
      : subtotal + taxInr;

  const addItemsToStock = async () => {
    if (normalized.length === 0) return;
    setAddingStock(true);
    setError(null);
    try {
      const res = await apiRequest<{ added_skus: number; updated_skus: number }>(
        "/api/v1/vyapar/stock-from-bill",
        {
          method: "POST",
          body: JSON.stringify({
            supplier: customer.trim() || data.supplier || "Supplier Bill",
            tax_inr: taxInr,
            total_inr: grandTotal,
            items: normalized.map((row) => ({
              name: row.label,
              qty: Math.max(1, Math.round(row.qty)),
              rate_inr: row.rate,
            })),
          }),
        }
      );
      setStockAdded(`+${res.added_skus} new, ${res.updated_skus} updated in Stock`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add items to stock.");
    } finally {
      setAddingStock(false);
    }
  };

  const saveInvoice = async () => {
    if (normalized.length === 0) return;
    setSaving(true);
    setError(null);
    const invNo =
      data.invoice_no?.trim() ||
      `NX-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 899)}`;
    try {
      const saved = await apiRequest<{ invoice_number: string; total_inr: number }>(
        "/api/v1/finance/invoices",
        {
          method: "POST",
          body: JSON.stringify({
            invoice_number: invNo,
            customer_name: customer.trim() || "Walk-in Customer",
            due_date: data.date || undefined,
            tax_rate_pct: taxRate,
            source: mode === "scanned" ? "gemma4_bill_scan" : "voice_bill_studio",
            notes: data.notes || (mode === "scanned" ? `Supplier: ${data.supplier || "Unknown"}` : "Created via NEXORA Voice Studio"),
            items: normalized.map((row) => ({
              description: row.label,
              quantity: Math.round(row.qty),
              unit_price_inr: row.rate,
            })),
          }),
        }
      );
      setSavedNo(saved.invoice_number);
      onSaved?.(saved.invoice_number, saved.total_inr);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save draft invoice.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 w-full max-w-md rounded-2xl border border-[#DEC0B8] bg-[#FFFBF9] p-3.5 text-xs shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#DEC0B8] pb-2">
        <div className="flex items-center gap-1.5 font-bold text-[#241916]">
          <FileText className="h-3.5 w-3.5 text-[#D94E2A]" />
          {mode === "scanned" ? "Bill Rates Extracted" : "Draft Bill Preview"}
        </div>
        <span className="rounded-full bg-[#FFF1ED] px-2 py-0.5 text-[10px] font-bold text-[#973311]">
          {savedNo ? `Saved ${savedNo}` : "Review first"}
        </span>
      </div>

      <div className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_72px_72px]">
        <input
          value={customer}
          onChange={(e) => setCustomer(e.target.value)}
          disabled={Boolean(savedNo)}
          placeholder={mode === "scanned" ? "Supplier name" : "Customer name"}
          className="rounded-lg border border-[#DEC0B8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#241916] focus:border-[#973311] focus:outline-none disabled:opacity-70"
        />
        <label className="flex items-center gap-1 rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[10px] font-bold text-[#57423C]">
          Disc%
          <input
            type="number"
            min={0}
            max={90}
            value={discountPct}
            disabled={Boolean(savedNo)}
            onChange={(e) => setDiscountPct(Number(e.target.value) || 0)}
            className="w-full bg-transparent text-right text-xs text-[#241916] focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-1 rounded-lg border border-[#DEC0B8] bg-white px-2 py-1 text-[10px] font-bold text-[#57423C]">
          GST%
          <input
            type="number"
            min={0}
            max={50}
            value={taxRate}
            disabled={Boolean(savedNo)}
            onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
            className="w-full bg-transparent text-right text-xs text-[#241916] focus:outline-none"
          />
        </label>
      </div>

      {normalized.length > 0 && (
        <div className="mt-2.5 overflow-x-auto rounded-xl border border-[#F0DCD6] bg-white">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-[#FFF1ED]/70 text-[#6F5A53]">
              <tr>
                <th className="px-2.5 py-1.5 font-bold">Item</th>
                <th className="px-2 py-1.5 text-right font-bold">Qty</th>
                <th className="px-2 py-1.5 text-right font-bold">Rate</th>
                <th className="px-2.5 py-1.5 text-right font-bold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F6E6E1]">
              {normalized.map((row, idx) => (
                <tr key={`${row.label}-${idx}`}>
                  <td className="px-2.5 py-1.5 font-medium text-[#241916]">{row.label}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-[#57423C]">{row.qty}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-[#57423C]">
                    ₹{row.rate.toFixed(0)}
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-bold tabular-nums text-[#241916]">
                    ₹{row.lineTotal.toFixed(0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#57423C]">
        <span>
          Sub: ₹{subtotal.toFixed(0)} · CGST ₹{halfTax.toFixed(0)} + SGST ₹{halfTax.toFixed(0)}
        </span>
        <span className="text-sm font-extrabold text-[#141110]">₹{grandTotal.toFixed(2)}</span>
      </div>

      {error && <p className="mt-1.5 text-[11px] font-medium text-[#93000A]">{error}</p>}
      {stockAdded && (
        <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#DDF3E4] px-2.5 py-0.5 text-[10px] font-bold text-[#0F472A]">
          <CheckCircle2 className="h-3 w-3" /> {stockAdded}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap gap-2">
        {savedNo ? (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#DDF3E4] px-3 py-1 text-[11px] font-bold text-[#0F472A]">
            <CheckCircle2 className="h-3.5 w-3.5" /> Saved {savedNo}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void saveInvoice()}
            disabled={saving || normalized.length === 0}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#241916] px-4 py-2 text-xs font-bold text-white hover:bg-[#3B2E2B] disabled:opacity-40"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Save Draft Bill
          </button>
        )}

        {mode === "scanned" && !stockAdded && (
          <button
            type="button"
            onClick={() => void addItemsToStock()}
            disabled={addingStock || normalized.length === 0}
            className="inline-flex items-center gap-1 rounded-full border border-[#DEC0B8] bg-[#FFF1ED] px-3 py-2 text-[11px] font-bold text-[#973311] hover:bg-[#FFE4DD] disabled:opacity-40"
          >
            {addingStock ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <PackagePlus className="h-3.5 w-3.5" />
            )}
            Add to Stock
          </button>
        )}

        <button
          type="button"
          onClick={() => window.print()}
          title="Print slip / PDF"
          className="inline-flex items-center justify-center rounded-full border border-[#DEC0B8] bg-white px-3 py-2 text-[#57423C] hover:bg-[#FFF1ED]"
        >
          <Printer className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
