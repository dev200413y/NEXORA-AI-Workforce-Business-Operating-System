import { StatusBadge } from "@/components/status-badge";

const AGENTS = [
  {
    name: "Core Orchestrator",
    phase: "Phase 3",
    tier: "Tier 1–2",
    role: "Intent routing, planning, context retrieval, and outcome verification.",
  },
  {
    name: "Operations & Inventory",
    phase: "Phase 3",
    tier: "Tier 1–2",
    role: "Product catalogue lookup, stock alerts, suppliers, and PO drafts.",
  },
  {
    name: "Sales & CRM",
    phase: "Phase 3",
    tier: "Tier 1–3",
    role: "Lead qualification, cautious deduplication, CRM activities, and follow-ups.",
  },
  {
    name: "Customer Support",
    phase: "Phase 4",
    tier: "Tier 1–3",
    role: "Enquiries, ticket classification, response drafts, and human escalation.",
  },
  {
    name: "Marketing & Content",
    phase: "Phase 4",
    tier: "Tier 1–3",
    role: "Brand voice profiles, multi-channel content packs, and calendar exports.",
  },
  {
    name: "Voice & Calling",
    phase: "Phase 5",
    tier: "Tier 1–3",
    role: "Saaras v4 STT, Bulbul v4-flash TTS, call summaries, and callbacks.",
  },
  {
    name: "Analytics & Insights",
    phase: "Phase 5",
    tier: "Tier 1",
    role: "Evidence-backed Daily Business Pulse linking back to source records.",
  },
  {
    name: "Finance & Billing",
    phase: "Later",
    tier: "Tier 1–2 (Tier 4 blocked)",
    role: "Invoices, Document AI validation, and overdue reminder drafts.",
  },
  {
    name: "Personal Assistant",
    phase: "Later",
    tier: "Tier 1–3",
    role: "Personal email, calendar, reminders, strictly isolated from company data.",
  },
];

export default function WorkforcePage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">AI Workforce</h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Specialist agents share the same workspace permissions, typed tool registry, and audit
          ledger. The orchestrator never grants extra privileges.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {AGENTS.map((a) => (
          <div key={a.name} className="rounded-lg border bg-surface p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-ink">{a.name}</p>
              <StatusBadge status="draft" label={a.phase} />
            </div>
            <p className="text-xs text-ink-muted">{a.role}</p>
            <p className="text-[11px] font-mono text-ink-muted">Policy: {a.tier}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
