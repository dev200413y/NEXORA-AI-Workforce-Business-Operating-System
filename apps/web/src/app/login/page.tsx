"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Sparkles, Moon, Sun } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useTheme } from "@/components/theme-provider";
import { StatusBadge } from "@/components/status-badge";
import { ApiError } from "@/lib/api";
import { signInWithGoogleFirebase } from "@/lib/firebase";

export default function LoginPage() {
  const { user, loading, demoLogin, firebaseLogin, login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceType, setWorkspaceType] = useState<
    "personal" | "creator" | "business" | "agency" | "enterprise"
  >("business");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/studio");
    }
  }, [loading, user, router]);

  const handleDemo = async (account: "retail" | "creator") => {
    setError(null);
    setSubmitting(true);
    try {
      await demoLogin(account);
      router.replace("/studio");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Demo login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const idToken = await signInWithGoogleFirebase();
      await firebaseLogin(idToken);
      router.replace("/studio");
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Google sign-in failed.";
      if (msg.includes("operation-not-allowed")) {
        setError("Enable Google Sign-In in Firebase Console → Authentication → Sign-in method.");
      } else if (msg.includes("unauthorized-domain")) {
        setError("Add this domain in Firebase Console → Authentication → Authorized domains.");
      } else if (!msg.includes("popup-closed-by-user")) {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({
          email,
          full_name: fullName,
          password,
          workspace_name: workspaceName,
          workspace_type: workspaceType,
        });
      }
      router.replace("/studio");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="flex h-14 items-center justify-between border-b bg-surface px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 text-accent ring-1 ring-accent/30">
            <span className="text-sm font-bold">N</span>
          </div>
          <span className="text-sm font-semibold tracking-tight text-ink">NEXORA</span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-1.5 rounded-md border bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
        >
          {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {theme === "dark" ? "Light" : "Dark"}
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-10">
        <div className="grid w-full gap-8 lg:grid-cols-2 lg:items-start">
          {/* Left column: positioning + demo workspaces */}
          <div className="space-y-6">
            <div>
              <StatusBadge status="demo" label="Phase 1 • Foundation" />
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">
                One intelligence.
                <br />
                Every team. Every workflow.
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                NEXORA is a multi-tenant, permission-aware AI Workforce Platform. Connect your
                records, delegate to specialist agents, approve external actions, and verify every
                outcome in the audit ledger.
              </p>
            </div>

            <div className="rounded-lg border bg-surface p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Isolated Demo Workspaces
              </div>
              <p className="text-xs text-ink-muted">
                Enter a clearly labelled sample workspace backed by the real database and API. No
                live emails, calls, posts, or payments are executed.
              </p>
              <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemo("retail")}
                  className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2.5 text-left hover:bg-accent/20 disabled:opacity-50"
                >
                  <p className="text-xs font-semibold text-ink">Kaveri Retail Co.</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    Business • Inventory, CRM, Approvals
                  </p>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemo("creator")}
                  className="rounded-md border bg-canvas px-3 py-2.5 text-left hover:bg-surface-muted disabled:opacity-50"
                >
                  <p className="text-xs font-semibold text-ink">Apex Creator Studio</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    Creator • Isolated second tenant
                  </p>
                </button>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-ink-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-teal" />
              <p>
                Workspace tenancy is resolved server-side from your signed JWT session and verified
                membership. Client-supplied tenant IDs are never trusted.
              </p>
            </div>
          </div>

          {/* Right column: Sign in / Register form */}
          <div className="rounded-lg border bg-surface p-6">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogle()}
              className="mb-4 flex w-full items-center justify-center gap-2.5 rounded-md border bg-canvas px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-surface-muted disabled:opacity-50"
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent/15 text-xs font-extrabold text-accent">
                G
              </span>
              Continue with Google
            </button>
            <div className="mb-4 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              <span className="h-px flex-1 bg-border" />
              or with email
              <span className="h-px flex-1 bg-border" />
            </div>

            <div className="flex rounded-md border bg-canvas p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 rounded px-3 py-1.5 ${
                  mode === "login" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`flex-1 rounded px-3 py-1.5 ${
                  mode === "register" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
                }`}
              >
                Create workspace
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === "register" && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-muted">
                      Full name
                    </label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                      placeholder="Aarav Sharma"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink-muted">
                        Workspace name
                      </label>
                      <input
                        required
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        className="w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                        placeholder="Sharma Electronics"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink-muted">
                        Workspace type
                      </label>
                      <select
                        value={workspaceType}
                        onChange={(e) =>
                          setWorkspaceType(
                            e.target.value as
                              | "personal"
                              | "creator"
                              | "business"
                              | "agency"
                              | "enterprise"
                          )
                        }
                        className="w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                      >
                        <option value="personal">Personal</option>
                        <option value="creator">Creator</option>
                        <option value="business">Business</option>
                        <option value="agency">Agency</option>
                        <option value="enterprise">Enterprise</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-muted">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  placeholder="you@company.com"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-muted">Password</label>
                <input
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  placeholder={mode === "register" ? "Minimum 8 characters" : "Enter password"}
                />
              </div>

              {error && (
                <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {submitting
                  ? "Working..."
                  : mode === "login"
                    ? "Sign in"
                    : "Create isolated workspace"}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
