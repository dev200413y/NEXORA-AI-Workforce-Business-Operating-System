"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatInr, formatRelativeTime } from "@/lib/api";
import type { ActivityItem, Customer, Lead, Paginated } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/state-panels";

export default function CrmPage() {
  const { activeWorkspace } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [contactName, setContactName] = useState("");
  const [valueInr, setValueInr] = useState("0");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, l, a] = await Promise.all([
        apiRequest<Paginated<Customer>>("/api/v1/crm/customers"),
        apiRequest<Paginated<Lead>>("/api/v1/crm/leads"),
        apiRequest<Paginated<ActivityItem>>("/api/v1/crm/activities"),
      ]);
      setCustomers(c.items);
      setLeads(l.items);
      setActivities(a.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load CRM data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, activeWorkspace?.workspace_id]);

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/api/v1/crm/leads", {
        method: "POST",
        body: JSON.stringify({
          title,
          contact_name: contactName || null,
          value_inr: Number(valueInr),
          source: "manual",
        }),
      });
      setTitle("");
      setContactName("");
      setValueInr("0");
      setShowAdd(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create lead.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingPanel label="Loading CRM records..." />;
  if (error) return <ErrorPanel message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">CRM & Sales</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Leads, customers, and verified activity timeline scoped to this workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          New Lead
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAddLead} className="rounded-lg border bg-surface p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="Lead title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              placeholder="Contact name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              type="number"
              min="0"
              placeholder="Estimated value (INR)"
              value={valueInr}
              onChange={(e) => setValueInr(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
          >
            {saving ? "Saving..." : "Save lead"}
          </button>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border bg-surface">
          <div className="border-b px-4 py-3 text-sm font-semibold text-ink">
            Leads ({leads.length})
          </div>
          <div className="divide-y">
            {leads.length === 0 ? (
              <div className="p-4">
                <EmptyPanel title="No leads yet" description="Create your first workspace lead." />
              </div>
            ) : (
              leads.map((lead) => (
                <div key={lead.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">{lead.title}</span>
                    <StatusBadge status={lead.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-ink-muted">
                    <span>{lead.contact_name || "Unassigned contact"}</span>
                    <span>{formatInr(lead.value_inr)}</span>
                    <span>Source: {lead.source}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-lg border bg-surface">
          <div className="border-b px-4 py-3 text-sm font-semibold text-ink">
            Customers ({customers.length})
          </div>
          <div className="divide-y">
            {customers.length === 0 ? (
              <div className="p-4">
                <EmptyPanel
                  title="No customers yet"
                  description="Customers linked to this workspace will appear here."
                />
              </div>
            ) : (
              customers.map((c) => (
                <div key={c.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">{c.name}</span>
                    {c.is_demo && <StatusBadge status="demo" />}
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {c.company || "Individual"} • {c.email || "No email"} • {c.phone || "No phone"}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="rounded-lg border bg-surface">
        <div className="border-b px-4 py-3 text-sm font-semibold text-ink">
          Activity Timeline ({activities.length})
        </div>
        <div className="divide-y">
          {activities.length === 0 ? (
            <p className="p-4 text-xs text-ink-muted">No CRM activities recorded yet.</p>
          ) : (
            activities.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <p className="text-xs font-medium text-ink">{a.summary}</p>
                  <p className="text-[11px] text-ink-muted">
                    {a.activity_type} • source: {a.source_agent || "manual"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.status} />
                  <span className="text-[11px] text-ink-muted">
                    {formatRelativeTime(a.created_at)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
