"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatInr } from "@/lib/api";
import type { Paginated, Product } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/state-panels";

export default function InventoryPage() {
  const { activeWorkspace } = useAuth();
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("General");
  const [price, setPrice] = useState("0");
  const [stockQty, setStockQty] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("10");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (lowStockOnly) params.set("low_stock_only", "true");
      const res = await apiRequest<Paginated<Product>>(
        `/api/v1/inventory/products?${params.toString()}`
      );
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load inventory.");
    } finally {
      setLoading(false);
    }
  }, [query, lowStockOnly]);

  useEffect(() => {
    void load();
  }, [load, activeWorkspace?.workspace_id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await apiRequest<Product>("/api/v1/inventory/products", {
        method: "POST",
        body: JSON.stringify({
          sku,
          name,
          category,
          unit_price_inr: Number(price),
          stock_qty: Number(stockQty),
          reorder_level: Number(reorderLevel),
        }),
      });
      setSku("");
      setName("");
      setPrice("0");
      setStockQty("0");
      setShowAdd(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create product.");
    } finally {
      setSaving(false);
    }
  };

  const adjustStock = async (product: Product, delta: number) => {
    const nextQty = Math.max(0, product.stock_qty + delta);
    try {
      await apiRequest<Product>(`/api/v1/inventory/products/${product.id}`, {
        method: "PATCH",
        body: JSON.stringify({ stock_qty: nextQty }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Stock update failed.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Products & Inventory</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Tenant-scoped catalogue powering Phase 3 grounded stock lookup.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          Add SKU
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="rounded-lg border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Create product</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="SKU (e.g. KVR-FAN-01)"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              required
              placeholder="Product name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink sm:col-span-2"
            />
            <input
              placeholder="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Unit price (INR)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                placeholder="Stock"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
              />
              <input
                type="number"
                min="0"
                placeholder="Reorder"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
              />
            </div>
          </div>
          {formError && <p className="text-xs text-rose-500">{formError}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
            >
              {saving ? "Saving..." : "Save product"}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-md border px-3 py-1.5 text-xs text-ink-muted"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SKU, name, or category..."
            className="w-full rounded-md border bg-surface py-1.5 pl-8 pr-3 text-xs text-ink"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
          />
          Low stock only
        </label>
      </div>

      {loading ? (
        <LoadingPanel label="Loading product catalogue..." />
      ) : error ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyPanel
          title="No products found"
          description="Add a SKU or clear your search filters."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-surface-muted/50 text-ink-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">SKU</th>
                <th className="px-4 py-2.5 font-medium">Product</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Price</th>
                <th className="px-4 py-2.5 font-medium">Stock</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Quick adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((p) => {
                const isLow = p.stock_qty <= p.reorder_level;
                return (
                  <tr key={p.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-2.5 font-mono text-ink">{p.sku}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink">{p.name}</span>
                        {p.is_demo && <StatusBadge status="demo" />}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-ink-muted">{p.category}</td>
                    <td className="px-4 py-2.5 text-ink">{formatInr(p.unit_price_inr)}</td>
                    <td className="px-4 py-2.5 text-ink">
                      {p.stock_qty} {p.unit}
                      <span className="ml-1 text-ink-muted">(min {p.reorder_level})</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        status={isLow ? "awaiting_approval" : "verified"}
                        label={isLow ? "Low stock" : "In stock"}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void adjustStock(p, -1)}
                          className="rounded border bg-canvas px-2 py-0.5 text-ink hover:bg-surface-muted"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => void adjustStock(p, 5)}
                          className="rounded border bg-canvas px-2 py-0.5 text-ink hover:bg-surface-muted"
                        >
                          +5
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
