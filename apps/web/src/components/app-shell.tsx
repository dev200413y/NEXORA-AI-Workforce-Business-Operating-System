"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpenText,
  Bot,
  Briefcase,
  Headphones,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PhoneCall,
  PlugZap,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Wand2,
  Workflow,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useTheme } from "@/components/theme-provider";
import { StatusBadge } from "@/components/status-badge";
import { LoadingPanel } from "@/components/state-panels";
import { signInWithGoogleFirebase } from "@/lib/firebase";
import { ApiError } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/ask", label: "Ask NEXORA", icon: Sparkles },
  { href: "/vyapar", label: "Admin Access", icon: Receipt },
  { href: "/knowledge", label: "Knowledge Base", icon: BookOpenText },
  { href: "/workforce", label: "AI Workforce", icon: Bot },
  { href: "/inbox", label: "Unified Inbox", icon: Inbox },
  { href: "/voice", label: "Voice & Calls", icon: PhoneCall },
  { href: "/crm", label: "CRM & Sales", icon: Briefcase },
  { href: "/support", label: "Customer Support", icon: Headphones },
  { href: "/creator", label: "Creator Studio", icon: Wand2 },
  { href: "/finance", label: "Finance & Billing", icon: Receipt },
  { href: "/inventory", label: "Products & Inventory", icon: Package },
  { href: "/automations", label: "Automations", icon: Workflow },
  { href: "/approvals", label: "Approvals", icon: ShieldCheck },
  { href: "/integrations", label: "Integrations", icon: PlugZap },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { loading, user, activeWorkspace, memberships, switchWorkspace, firebaseLogin, logout } =
    useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [gateBusy, setGateBusy] = React.useState(false);
  const [gateError, setGateError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <LoadingPanel label="Verifying workspace session..." />
      </div>
    );
  }

  if (!user || !activeWorkspace) {
    return null;
  }

  // Strict real-account gate for Admin Portal & Connectors (Demo guests stay on /studio & /store)
  if (activeWorkspace.is_demo) {
    const handleGoogleGate = async () => {
      setGateBusy(true);
      setGateError(null);
      try {
        const grant = await signInWithGoogleFirebase(true);
        await firebaseLogin(grant.idToken, undefined, {
          email: grant.email,
          accessToken: grant.accessToken,
          scopes: grant.scopes,
        });
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Google sign-in failed.";
        if (!msg.includes("popup-closed-by-user")) setGateError(msg);
      } finally {
        setGateBusy(false);
      }
    };

    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
        <div className="w-full max-w-md space-y-5 rounded-2xl border bg-surface p-7 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight text-ink">
              Sign in for Admin &amp; Connectors
            </h1>
            <p className="text-xs leading-relaxed text-ink-muted">
              Admin Access, Inventory, Billing, Tasks &amp; Google Connectors require your own
              verified account so your data stays private and isolated.
            </p>
          </div>
          {gateError && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
              {gateError}
            </p>
          )}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={gateBusy}
              onClick={() => void handleGoogleGate()}
              className="flex w-full items-center justify-center gap-2.5 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-canvas transition hover:opacity-90 disabled:opacity-60"
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#C7441B]">
                G
              </span>
              {gateBusy ? "Signing in..." : "Continue with Google"}
            </button>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-full border px-5 py-2.5 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              Sign in with Email / Password
            </Link>
            <Link
              href="/studio"
              className="inline-flex w-full items-center justify-center rounded-full px-5 py-2 text-xs font-medium text-ink-muted hover:text-ink"
            >
              ← Back to Voice Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r bg-surface">
      <div className="flex h-14 items-center justify-between border-b px-4">
        <Link href="/overview" className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 text-accent ring-1 ring-accent/30">
            <span className="text-sm font-bold">N</span>
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-ink">NEXORA</p>
            <p className="text-[10px] uppercase tracking-wider text-ink-muted">AI Workforce</p>
          </div>
        </Link>
        <button
          type="button"
          className="rounded p-1 text-ink-muted hover:bg-surface-muted lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-accent/12 text-accent"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t p-3 text-xs text-ink-muted">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-medium text-ink">{user.full_name}</span>
          <StatusBadge status={activeWorkspace.is_demo ? "demo" : "live"} />
        </div>
        <p className="mt-0.5 truncate text-[11px]">{user.email}</p>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close drawer backdrop"
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-surface px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border p-1.5 text-ink-muted hover:bg-surface-muted lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              {memberships.length > 1 ? (
                <select
                  aria-label="Workspace switcher"
                  value={activeWorkspace.workspace_id}
                  onChange={(e) => void switchWorkspace(e.target.value)}
                  className="rounded-md border bg-canvas px-2.5 py-1 text-xs font-medium text-ink"
                >
                  {memberships.map((m) => (
                    <option key={m.workspace_id} value={m.workspace_id}>
                      {m.workspace_name} ({m.role})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="truncate text-sm font-semibold text-ink">
                  {activeWorkspace.workspace_name}
                </span>
              )}
              <span className="hidden rounded border bg-surface-muted px-2 py-0.5 text-[11px] capitalize text-ink-muted sm:inline">
                {activeWorkspace.workspace_type} • {activeWorkspace.role}
              </span>
              {activeWorkspace.is_demo && <StatusBadge status="demo" label="Demo workspace" />}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-md border bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
              title="Toggle light/dark theme"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>
          </div>
        </header>

        {activeWorkspace.is_demo && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D94E2A]/25 bg-[#FFF1ED] px-4 py-2 text-xs text-[#7A2A12] dark:bg-[#2B1813] dark:text-[#FFD6C9] lg:px-6">
            <span>
              <strong>Explore mode</strong> — sample workspace with free limits so you can look
              around. Sign in to save your own company docs, billing &amp; live store.
            </span>
            <Link
              href="/login"
              className="rounded-full bg-[#D94E2A] px-3.5 py-1 text-[11px] font-bold text-white hover:bg-[#C2411F]"
            >
              Sign in / Create workspace
            </Link>
          </div>
        )}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
