"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileUp, Loader2, Plus, Send } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatInr, formatRelativeTime, getStoredToken } from "@/lib/api";
import type { Invoice, InvoiceParseOut, Paginated } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/state-panels";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

export default function FinancePage() {
  const { activeWorkspace } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [invNumber, setInvNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [taxRate, setTaxRate] = useState("18");
  const [itemDesc, setItemDesc] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemPrice, setItemPrice] = useState("0");
  const [saving, setSaving] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<InvoiceParseOut | null>(null);
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<Paginated<Invoice>>("/api/v1/finance/invoices");
      setInvoices(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load invoices.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, activeWorkspace?.workspace_id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest<Invoice>("/api/v1/finance/invoices", {
        method: "POST",
        body: JSON.stringify({
          invoice_number: invNumber,
          customer_name: customerName,
          due_date: dueDate || null,
          tax_rate_pct: Number(taxRate),
          items: [
            {
              description: itemDesc,
              quantity: Number(itemQty),
              unit_price_inr: Number(itemPrice),
            },
          ],
        }),
      });
      setInvNumber("");
      setCustomerName("");
      setItemDesc("");
      setItemQty("1");
      setItemPrice("0");
      setShowCreate(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create invoice.");
    } finally {
      setSaving(false);
    }
  };

  const handleParseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setError(null);
    setParsed(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/v1/finance/parse-invoice`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        body: form,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(body?.error?.message || `Parse failed (${res.status})`);
      }
      setParsed((await res.json()) as InvoiceParseOut);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Document AI extraction failed.");
    } finally {
      setParsing(false);
      e.target.value = "";
    }
  };

  const markPaid = async (id: string) => {
    try {
      await apiRequest(`/api/v1/finance/invoices/${id}/mark-paid`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to mark invoice paid.");
    }
  };

  const queueReminder = async (inv: Invoice) => {
    try {
      await apiRequest(`/api/v1/finance/invoices/${inv.id}/queue-reminder`, { method: "POST" });
      setQueuedNotice(`Payment reminder for ${inv.invoice_number} queued in Approval Inbox.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to queue reminder.");
    }
  };

  if (loading) return <LoadingPanel label="Loading Finance & Billing..." />;

  const previewSub = Math.max(0, Number(itemQty) || 0) * Math.max(0, Number(itemPrice) || 0);
  const previewTotal = previewSub * (1 + Math.max(0, Number(taxRate) || 0) / 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">Finance & Billing</h1>
            <StatusBadge status="live" label="Sarvam Vision v1" />
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            Server-verified invoice arithmetic & Document AI extraction. Fund transfers (Tier 4)
            remain excluded from autonomous execution.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted">
            {parsing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
            ) : (
              <FileUp className="h-3.5 w-3.5 text-accent" />
            )}
            {parsing ? "Extracting..." : "Parse Invoice (Doc AI)"}
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => void handleParseFile(e)}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            New Invoice
          </button>
        </div>
      </div>

      {error && <ErrorPanel message={error} onRetry={load} />}

      {queuedNotice && (
        <div className="flex items-center justify-between rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-ink">
          <span>{queuedNotice}</span>
          <Link
            href="/approvals"
            className="font-semibold text-amber-700 hover:underline dark:text-amber-300"
          >
            Open Approvals →
          </Link>
        </div>
      )}

      {parsed && (
        <div className="rounded-lg border bg-surface p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-ink">
              Document AI Result ({parsed.model}) — Human Review Required
            </span>
            <StatusBadge status={parsed.status} />
          </div>
          <p className="text-ink-muted">{parsed.note}</p>
          <pre className="overflow-x-auto rounded border bg-canvas p-3 text-[11px] text-ink">
            {JSON.stringify(parsed.extracted, null, 2)}
          </pre>
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="rounded-lg border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Create Draft Invoice</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              required
              placeholder="Invoice # (e.g. INV-2026-101)"
              value={invNumber}
              onChange={(e) => setInvNumber(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              required
              placeholder="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink sm:col-span-2"
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              required
              placeholder="Line item description"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink sm:col-span-2"
            />
            <input
              type="number"
              min="1"
              placeholder="Qty"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Unit price (INR)"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1">
                GST %:
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-16 rounded border bg-canvas px-2 py-1 text-ink"
                />
              </label>
              <span>Estimated total: {formatInr(previewTotal)}</span>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-white"
            >
              {saving ? "Saving..." : "Save Draft Invoice"}
            </button>
          </div>
        </form>
      )}

      {invoices.length === 0 ? (
        <EmptyPanel
          title="No invoices yet"
          description="Create a structured draft invoice or parse an uploaded PDF/image with Sarvam Document AI."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-surface-muted/50 text-ink-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Invoice #</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Due</th>
                <th className="px-4 py-2.5 font-medium">Total (incl. GST)</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-surface-muted/40">
                  <td className="px-4 py-2.5 font-mono text-ink">{inv.invoice_number}</td>
                  <td className="px-4 py-2.5 text-ink">
                    <p className="font-medium">{inv.customer_name}</p>
                    <p className="text-[10px] text-ink-muted">
                      {formatRelativeTime(inv.created_at)}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-ink-muted">{inv.due_date || "—"}</td>
                  <td className="px-4 py-2.5 font-medium text-ink">
                    {formatInr(inv.total_inr)}
                    <span className="ml-1 text-[10px] text-ink-muted">
                      (tax {formatInr(inv.tax_inr)})
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge
                      status={inv.status === "paid" ? "verified" : inv.status}
                      label={inv.status === "paid" ? "Paid" : undefined}
                    />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {inv.status !== "paid" && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void queueReminder(inv)}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300"
                        >
                          <Send className="h-3 w-3" />
                          Reminder
                        </button>
                        <button
                          type="button"
                          onClick={() => void markPaid(inv.id)}
                          className="inline-flex items-center gap-1 rounded border bg-canvas px-2 py-1 text-[11px] text-ink hover:bg-surface-muted"
                        >
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          Mark Paid
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
