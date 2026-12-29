"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Download,
  Globe,
  Loader2,
  Plus,
  ReceiptIndianRupee,
  Sparkles,
  Volume2,
} from "lucide-react";
import { StudioStoreArtifact } from "@/components/studio-store-artifact";
import { VyaparCookbookPanel } from "@/components/vyapar-cookbook-panel";
import { apiRequest, ApiError, formatInr, getStoredToken } from "@/lib/api";
import type { Invoice, Paginated, StoreConfigData } from "@/lib/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

interface TaxSummary {
  workspace_name: string;
  invoice_count: number;
  purchase_bill_count: number;
  taxable_sales_inr: number;
  cgst_collected_inr: number;
  sgst_collected_inr: number;
  total_output_gst_inr: number;
  estimated_input_gst_inr: number;
  estimated_net_gst_payable_inr: number;
  gross_sales_inr: number;
  collected_sales_inr: number;
  pending_sales_inr: number;
  disclaimer: string;
}

interface KhataData {
  total_receivable_inr: number;
  total_payable_inr: number;
  parties: Array<{
    party_name: string;
    party_phone: string | null;
    party_type: string;
    balance_due_inr: number;
    entry_count: number;
  }>;
  entries: Array<{
    id: string;
    party_name: string;
    party_type: string;
    entry_type: string;
    amount_inr: number;
    note: string | null;
    created_at: string;
  }>;
}

export default function VyaparMiniAppPage() {
  const [tab, setTab] = useState<"tax" | "khata" | "builder" | "toolkit">("tax");
  const [tax, setTax] = useState<TaxSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [khata, setKhata] = useState<KhataData | null>(null);
  const [storeConfig, setStoreConfig] = useState<StoreConfigData | null>(null);
  const [storePath, setStorePath] = useState("/store/kaveri-retail-demo");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Khata quick-entry state
  const [partyName, setPartyName] = useState("");
  const [entryType, setEntryType] = useState<
    "credit_sale" | "payment_received" | "purchase" | "payment_made"
  >("credit_sale");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [savingKhata, setSavingKhata] = useState(false);

  // glm5.3 Store Builder state
  const [builderPrompt, setBuilderPrompt] = useState(
    "Modern Indian kirana & organic store — warm sage green & cream theme, 30 min delivery, WhatsApp ordering, clear expiry deals"
  );
  const [builderModel, setBuilderModel] = useState<"glm5.3" | "glm5.3-flash">("glm5.3");
  const [building, setBuilding] = useState(false);
  const [builderMeta, setBuilderMeta] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, iRes, kRes, sRes] = await Promise.all([
        apiRequest<TaxSummary>("/api/v1/vyapar/tax-summary"),
        apiRequest<Paginated<Invoice>>("/api/v1/finance/invoices"),
        apiRequest<KhataData>("/api/v1/vyapar/khata"),
        apiRequest<{ storefront_path: string; store_config: StoreConfigData | null }>(
          "/api/v1/builder/store-config"
        ),
      ]);
      setTax(tRes);
      setInvoices(iRes.items);
      setKhata(kRes);
      setStorePath(sRes.storefront_path);
      setStoreConfig(sRes.store_config);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load Admin Access workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const downloadCsv = async () => {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/vyapar/tax-export.csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "nexora-gst-ca-export.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV download failed.");
    }
  };

  const addKhata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim() || !Number(amount)) return;
    setSavingKhata(true);
    setError(null);
    try {
      await apiRequest("/api/v1/vyapar/khata", {
        method: "POST",
        body: JSON.stringify({
          party_name: partyName.trim(),
          party_type:
            entryType === "purchase" || entryType === "payment_made" ? "supplier" : "customer",
          entry_type: entryType,
          amount_inr: Number(amount),
          note: note.trim() || undefined,
        }),
      });
      setPartyName("");
      setAmount("");
      setNote("");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save ledger entry.");
    } finally {
      setSavingKhata(false);
    }
  };

  const generateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!builderPrompt.trim()) return;
    setBuilding(true);
    setError(null);
    setBuilderMeta(null);
    try {
      const res = await apiRequest<{
        storefront_path: string;
        model_id: string;
        latency_ms: number;
        store_config: StoreConfigData;
      }>("/api/v1/builder/generate-store", {
        method: "POST",
        body: JSON.stringify({ prompt: builderPrompt.trim(), model: builderModel }),
      });
      setStorePath(res.storefront_path);
      setStoreConfig(res.store_config);
      setBuilderMeta(`Published live via ${res.model_id} in ${res.latency_ms} ms`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Store generation failed.");
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--primary)]">
            Admin Access
          </p>
          <h1
            className="text-2xl font-extrabold tracking-tight"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Billing, GST, Party Ledger &amp; Store Builder
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Manage invoices, dues, taxes, and your{" "}
            <Link href={storePath} className="font-bold text-[var(--primary)] hover:underline">
              live storefront
            </Link>{" "}
            — or upload company docs in{" "}
            <Link href="/knowledge" className="font-bold text-[var(--primary)] hover:underline">
              Knowledge Base
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void downloadCsv()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-bold hover:border-[var(--primary)]"
          >
            <Download className="h-3.5 w-3.5" /> Export GST CSV (CA)
          </button>
          <Link
            href={storePath}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white"
          >
            Live Shop <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {(
          [
            ["tax", "GST & Tax Summary", ReceiptIndianRupee],
            ["khata", "Party Khata (Udhaar)", BookOpen],
            ["builder", "AI Store Builder (glm5.3)", Globe],
            ["toolkit", "Soundbox · Charts · PPTX", Volume2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === id
                ? "bg-[var(--primary)] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-[var(--muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading Admin Access…
        </div>
      ) : tab === "tax" && tax ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Taxable Sales", formatInr(tax.taxable_sales_inr), `${tax.invoice_count} invoice(s)`],
              [
                "Output GST (CGST + SGST)",
                formatInr(tax.total_output_gst_inr),
                `${formatInr(tax.cgst_collected_inr)} + ${formatInr(tax.sgst_collected_inr)}`,
              ],
              [
                "Input Tax Credit (Est.)",
                formatInr(tax.estimated_input_gst_inr),
                `${tax.purchase_bill_count} purchase bill(s)`,
              ],
              [
                "Est. Net GST Payable",
                formatInr(tax.estimated_net_gst_payable_inr),
                "CA review draft",
              ],
            ].map(([label, val, sub]) => (
              <div
                key={label}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <p className="text-xs font-semibold text-[var(--muted)]">{label}</p>
                <p className="mt-1 text-2xl font-extrabold">{val}</p>
                <p className="mt-0.5 text-[11px] text-[var(--muted)]">{sub}</p>
              </div>
            ))}
          </div>

          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
            <strong>Honest Tax Note:</strong> {tax.disclaimer}
          </p>

          <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Invoice #</th>
                  <th className="px-4 py-2.5 font-bold">Party</th>
                  <th className="px-4 py-2.5 text-right font-bold">Taxable</th>
                  <th className="px-4 py-2.5 text-right font-bold">CGST / SGST</th>
                  <th className="px-4 py-2.5 text-right font-bold">Total</th>
                  <th className="px-4 py-2.5 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[var(--muted)]">
                      No invoices yet — dictate one in <Link href="/studio" className="font-bold underline">Voice Studio</Link>.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold">{inv.invoice_number}</td>
                      <td className="px-4 py-2.5">{inv.customer_name}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatInr(inv.subtotal_inr)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatInr(inv.tax_inr / 2)} + {formatInr(inv.tax_inr / 2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                        {formatInr(inv.total_inr)}
                      </td>
                      <td className="px-4 py-2.5 uppercase text-[10px] font-bold">{inv.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "khata" && khata ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Total To Receive (Customers Baki)
              </p>
              <p className="mt-1 text-2xl font-extrabold">{formatInr(khata.total_receivable_inr)}</p>
            </div>
            <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4">
              <p className="text-xs font-semibold text-orange-700 dark:text-orange-300">
                Total To Pay (Suppliers)
              </p>
              <p className="mt-1 text-2xl font-extrabold">{formatInr(khata.total_payable_inr)}</p>
            </div>
          </div>

          <form
            onSubmit={addKhata}
            className="grid gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-[1.2fr_1fr_0.8fr_1fr_auto]"
          >
            <input
              required
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="Party / customer name"
              className="rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-xs"
            />
            <select
              value={entryType}
              onChange={(e) =>
                setEntryType(
                  e.target.value as "credit_sale" | "payment_received" | "purchase" | "payment_made"
                )
              }
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
            >
              <option value="credit_sale">Udhaar Given (+)</option>
              <option value="payment_received">Payment Received (-)</option>
              <option value="purchase">Supplier Bill (+)</option>
              <option value="payment_made">Paid Supplier (-)</option>
            </select>
            <input
              required
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount ₹"
              className="rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-xs"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional)"
              className="rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={savingKhata}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h2 className="text-sm font-bold">Party Balances</h2>
              <div className="mt-3 divide-y divide-[var(--border)] text-xs">
                {khata.parties.length === 0 ? (
                  <p className="py-6 text-center text-[var(--muted)]">
                    No parties yet. Say &ldquo;Ramesh ko 500 udhaar likho&rdquo; in Studio!
                  </p>
                ) : (
                  khata.parties.map((p) => (
                    <div key={`${p.party_type}-${p.party_name}`} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-bold">{p.party_name}</p>
                        <p className="text-[11px] text-[var(--muted)]">
                          {p.party_type} · {p.entry_count} entries
                        </p>
                      </div>
                      <span className="font-extrabold tabular-nums">
                        {formatInr(Math.abs(p.balance_due_inr))}{" "}
                        <span className="text-[10px] font-semibold text-[var(--muted)]">
                          {p.balance_due_inr > 0 ? "due" : "settled"}
                        </span>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h2 className="text-sm font-bold">Recent Ledger Entries</h2>
              <div className="mt-3 divide-y divide-[var(--border)] text-xs">
                {khata.entries.slice(0, 12).map((en) => (
                  <div key={en.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{en.party_name}</p>
                      <p className="truncate text-[11px] text-[var(--muted)]">
                        {en.entry_type.replace("_", " ")} {en.note ? `· ${en.note}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums">{formatInr(en.amount_inr)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
          <form
            onSubmit={generateStore}
            className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                Describe your online store — published instantly
              </h2>
              <select
                value={builderModel}
                onChange={(e) => setBuilderModel(e.target.value as "glm5.3" | "glm5.3-flash")}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-bold"
              >
                <option value="glm5.3">glm5.3 (Flagship)</option>
                <option value="glm5.3-flash">glm5.3-flash (Fast)</option>
              </select>
            </div>
            <textarea
              rows={4}
              value={builderPrompt}
              onChange={(e) => setBuilderPrompt(e.target.value)}
              placeholder="e.g. Modern organic bakery website — forest green & cream theme, 45 min delivery, WhatsApp ordering..."
              className="w-full rounded-xl border border-[var(--border)] bg-transparent p-3 text-sm focus:border-[var(--primary)] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[var(--muted)]">
                {builderMeta || "Synced live with your workspace Products DB & Mayura 11-lang translate."}
              </span>
              <button
                type="submit"
                disabled={building}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-6 py-2.5 text-xs font-bold text-white"
              >
                {building ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
                Generate &amp; Publish Live
              </button>
            </div>
          </form>

          {storeConfig && (
            <div className="w-full lg:w-[400px]">
              <StudioStoreArtifact config={storeConfig} storefrontPath={storePath} />
            </div>
          )}
        </div>
      )}

      {!loading && tab === "toolkit" && <VyaparCookbookPanel />}
    </div>
  );
}
