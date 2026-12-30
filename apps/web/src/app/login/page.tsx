"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ApiError } from "@/lib/api";
import { signInWithGoogleFirebase } from "@/lib/firebase";

export default function LoginPage() {
  const { user, loading, firebaseLogin, login, register } = useAuth();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("register");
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
    if (!loading && user && !user.is_demo) {
      router.replace("/studio");
    }
  }, [loading, user, router]);

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const grant = await signInWithGoogleFirebase(true);
      await firebaseLogin(grant.idToken, workspaceName.trim() || undefined, {
        email: grant.email,
        accessToken: grant.accessToken,
        scopes: grant.scopes,
      });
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
        await login(email.trim(), password);
      } else {
        await register({
          email: email.trim(),
          full_name: fullName.trim() || email.split("@")[0],
          password,
          workspace_name: workspaceName.trim() || `${fullName.trim() || "My"} Workspace`,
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
    <div
      className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-x-clip bg-[#FAF5F0] px-4 py-10 text-[#1D1614]"
      style={{ fontFamily: "var(--font-pt-sans), var(--font-devanagari), sans-serif" }}
    >
      {/* Matching ambient spatial backdrop from /studio */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          backgroundImage: [
            "radial-gradient(circle at 22% 20%, rgba(217,78,42,0.14) 0%, transparent 45%)",
            "radial-gradient(circle at 82% 26%, rgba(14,124,144,0.11) 0%, transparent 42%)",
            "radial-gradient(rgba(90,65,55,0.065) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "auto, auto, 26px 26px",
        }}
      />

      {/* Brand Header */}
      <Link href="/" className="mb-6 flex items-center gap-2.5">
        <span className="h-9 w-9 overflow-hidden rounded-xl border border-[#E9DCD5] bg-white shadow-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nexora-hero-bot.jpg" alt="NEXORA" className="h-full w-full object-cover" />
        </span>
        <span
          className="text-xl font-extrabold tracking-tight text-[#141110]"
          style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
        >
          NEXORA
        </span>
      </Link>

      {/* Single Unified Warm Editorial Auth Card (matches /studio popup!) */}
      <main className="w-full max-w-md rounded-3xl border border-[#E5D4CA] bg-white/95 p-6 shadow-[0_24px_60px_-24px_rgba(20,17,16,0.25)] backdrop-blur-xl sm:p-7">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#973311]">
          <Sparkles className="h-3.5 w-3.5" />
          One Account · Your Own Store &amp; Data
        </div>
        <h1
          className="mt-1.5 text-2xl font-bold tracking-tight text-[#141110]"
          style={{ fontFamily: "var(--font-gelasio), serif" }}
        >
          Sign in to NEXORA
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#57423C]">
          Get your own isolated storefront, inventory, GST bills, Khata ledger &amp; Google
          Connectors — secured per account.
        </p>

        {/* Real 1-click Google Sign-In */}
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogle()}
          className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#DEC0B8] bg-white px-4 py-2.5 text-sm font-bold text-[#241916] shadow-xs transition hover:bg-[#FFF1ED] disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#973311]" />
          ) : (
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFE9E4] text-xs font-extrabold text-[#973311]">
              G
            </span>
          )}
          Continue with Google
          <span className="rounded-full bg-[#DDF3E4] px-2 py-0.5 text-[10px] font-bold text-[#0F472A]">
            Live
          </span>
        </button>

        <div className="my-4 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#884F3E]">
          <span className="h-px flex-1 bg-[#E7D8CF]" />
          or continue with email
          <span className="h-px flex-1 bg-[#E7D8CF]" />
        </div>

        <div className="mb-3 grid grid-cols-2 rounded-xl border border-[#DEC0B8] bg-[#FFFBF8] p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`rounded-lg py-1.5 transition ${
              mode === "register" ? "bg-[#973311] text-[#FFF8F6]" : "text-[#57423C]"
            }`}
          >
            Create account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-lg py-1.5 transition ${
              mode === "login" ? "bg-[#973311] text-[#FFF8F6]" : "text-[#57423C]"
            }`}
          >
            Sign in
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          {mode === "register" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="register-full-name"
                  name="fullName"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Your name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
                />
                <input
                  id="register-workspace-name"
                  name="workspaceName"
                  type="text"
                  placeholder="Shop / Business name"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  className="rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
                />
              </div>
              <select
                aria-label="Workspace type"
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
                className="w-full rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 text-[#241916] outline-none focus:border-[#973311]"
              >
                <option value="business">Business / Store / E-commerce</option>
                <option value="creator">Creator / Agency</option>
                <option value="personal">Personal / Student</option>
              </select>
            </>
          )}
          <input
            id="auth-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@business.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
          />
          <input
            id="auth-password"
            name="password"
            type="password"
            required
            minLength={mode === "register" ? 8 : undefined}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            placeholder={mode === "register" ? "Password (min 8 chars)" : "Password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
          />

          {error && (
            <p className="rounded-lg border border-[#BA1A1A]/30 bg-[#FFDAD6]/70 px-3 py-2 text-[11px] font-medium text-[#93000A]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#973311] px-4 py-2.5 text-xs font-bold text-[#FFF8F6] transition hover:bg-[#B84A27] disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {mode === "register" ? "Create my workspace" : "Sign in"}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between border-t border-dashed border-[#E7D8CF] pt-3 text-[11px] text-[#57423C]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0E7C90]" /> Isolated workspace DB
          </span>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1 font-bold text-[#973311] hover:underline"
          >
            Try Studio <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </main>
    </div>
  );
}
