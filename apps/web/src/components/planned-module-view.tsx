import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { DisconnectedPanel } from "@/components/state-panels";

export function PlannedModuleView({
  title,
  phase,
  summary,
  providerNote,
  providerName,
  capabilities,
}: {
  title: string;
  phase: string;
  summary: string;
  providerName: string;
  providerNote: string;
  capabilities: string[];
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
            <StatusBadge status="draft" label={phase} />
          </div>
          <p className="mt-1 text-sm text-ink-muted">{summary}</p>
        </div>
        <Link
          href="/integrations"
          className="rounded-md border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
        >
          View Integration Health
        </Link>
      </div>

      <DisconnectedPanel provider={providerName} reason={providerNote} />

      <div className="rounded-lg border bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink">Planned capabilities</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {capabilities.map((cap) => (
            <li
              key={cap}
              className="rounded-md border bg-canvas px-3 py-2 text-xs text-ink-muted"
            >
              {cap}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
