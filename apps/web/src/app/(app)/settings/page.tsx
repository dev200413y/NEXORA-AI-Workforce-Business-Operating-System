"use client";

import { useAuth } from "@/components/auth-provider";
import { useTheme } from "@/components/theme-provider";
import { StatusBadge } from "@/components/status-badge";

export default function SettingsPage() {
  const { user, activeWorkspace, memberships } = useAuth();
  const { theme, toggleTheme } = useTheme();

  if (!user || !activeWorkspace) return null;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Settings</h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Workspace identity, memberships, security defaults, and theme preference.
        </p>
      </div>

      <section className="rounded-lg border bg-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold text-ink">Active Workspace</h2>
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div>
            <p className="text-ink-muted">Name</p>
            <p className="mt-0.5 font-medium text-ink">{activeWorkspace.workspace_name}</p>
          </div>
          <div>
            <p className="text-ink-muted">Type / Mode</p>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="capitalize font-medium text-ink">
                {activeWorkspace.workspace_type}
              </span>
              <StatusBadge status={activeWorkspace.is_demo ? "demo" : "live"} />
            </div>
          </div>
          <div>
            <p className="text-ink-muted">Your Role</p>
            <p className="mt-0.5 capitalize font-medium text-ink">{activeWorkspace.role}</p>
          </div>
          <div>
            <p className="text-ink-muted">Server-Verified Memberships</p>
            <p className="mt-0.5 font-medium text-ink">{memberships.length}</p>
          </div>
        </div>
      </section>

      <section className="rounded-lg border bg-surface p-5 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">Appearance</h2>
          <p className="text-xs text-ink-muted">
            Current theme: <span className="capitalize font-medium text-ink">{theme}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-md border bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
        >
          Switch to {theme === "dark" ? "light" : "dark"} theme
        </button>
      </section>

      <section className="rounded-lg border bg-surface p-5 space-y-2 text-xs text-ink-muted">
        <h2 className="text-sm font-semibold text-ink">Security Policy Baseline</h2>
        <p>• Tenant isolation enforced strictly in backend queries via verified JWT membership.</p>
        <p>• Tier 3 external actions require explicit approval in the Approval Inbox.</p>
        <p>• Tier 4 financial transfers/refunds are excluded from autonomous execution.</p>
        <p>• API keys (Sarvam, OAuth, Telephony) remain strictly server-side.</p>
      </section>
    </div>
  );
}
