"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, Sparkles, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError } from "@/lib/api";
import { signInWithGoogleFirebase } from "@/lib/firebase";

interface AuthProviders {
  firebase_auth_enabled?: boolean;
  google_oauth_configured: boolean;
  demo_login_enabled: boolean;
}

export function StudioLoginModal({
  open,
  onClose,
  onAuthenticated,
  draftTitle,
  draftDue,
  draftPriority,
  draftContact,
  isDemoUser,
}: {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
  draftTitle: string;
  draftDue: string;
  draftPriority: string;
  draftContact: string;
  isDemoUser: boolean;
}) {
  const { firebaseLogin, login, register } = useAuth();
  const [providers, setProviders] = useState<AuthProviders | null>(null);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [fullName, setFullName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setGoogleNotice(null);
    setError(null);
    void apiRequest<AuthProviders>("/api/v1/auth/providers")
      .then(setProviders)
      .catch(() => setProviders({ google_oauth_configured: false, demo_login_enabled: true }));
  }, [open]);

  if (!open) return null;

  const handleGoogleClick = async () => {
    setBusy(true);
    setError(null);
    setGoogleNotice(null);
    try {
      const grant = await signInWithGoogleFirebase(true);
      await firebaseLogin(grant.idToken, workspaceName.trim() || undefined, {
        email: grant.email,
        accessToken: grant.accessToken,
        scopes: grant.scopes,
      });
      onAuthenticated();
      onClose();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Google sign-in failed.";
      if (msg.includes("operation-not-allowed")) {
        setGoogleNotice(
          "Enable Google Sign-In in Firebase Console → Authentication → Sign-in method → Google."
        );
      } else if (msg.includes("unauthorized-domain")) {
        setGoogleNotice(
          "Add this domain in Firebase Console → Authentication → Settings → Authorized domains."
        );
      } else if (!msg.includes("popup-closed-by-user")) {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "register") {
        await register({
          email: email.trim(),
          full_name: fullName.trim() || email.split("@")[0],
          password,
          workspace_name: workspaceName.trim() || `${fullName.trim() || "My"} Workspace`,
          workspace_type: "business",
        });
      } else {
        await login(email.trim(), password);
      }
      onAuthenticated();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-login-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241916]/45 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#DEC0B8] bg-[#FFF8F6] p-6 text-[#241916] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close login popup"
          className="absolute right-4 top-4 rounded-full p-1.5 text-[#57423C] hover:bg-[#FFE9E4]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#973311]">
          <Sparkles className="h-3.5 w-3.5" />
          Save & continue later
        </div>
        <h2
          id="studio-login-title"
          className="mt-1 text-2xl font-bold tracking-tight text-[#241916]"
          style={{ fontFamily: "var(--font-gelasio), serif" }}
        >
          {isDemoUser ? "Save this to your own account" : "Sign in to NEXORA"}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#57423C]">
          So we can keep everything in your own database and pick up right where we left off on
          your next call.
        </p>

        {draftTitle.trim() && (
          <div className="mt-4 rounded-xl border border-[#DEC0B8] bg-white p-3 text-xs">
            <p className="flex items-center gap-1.5 font-bold text-[#005C7A]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Ready to save (draft stays intact)
            </p>
            <p className="mt-1 font-bold text-[#241916]">{draftTitle}</p>
            <p className="mt-0.5 text-[#57423C]">
              {draftDue} · {draftPriority} priority
              {draftContact ? ` · ${draftContact}` : ""}
            </p>
          </div>
        )}

        {/* Real 1-click Google Sign-In via Firebase Auth (nexora-2f365) */}
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogleClick()}
          className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#DEC0B8] bg-white px-4 py-2.5 text-sm font-bold text-[#241916] shadow-xs transition hover:bg-[#FFF1ED] disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#973311]" />
          ) : (
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFE9E4] text-xs font-extrabold text-[#973311]">
              G
            </span>
          )}
          Continue with Google
          {providers?.firebase_auth_enabled !== false && (
            <span className="rounded-full bg-[#DDF3E4] px-2 py-0.5 text-[10px] font-bold text-[#0F472A]">
              Live
            </span>
          )}
        </button>

        {googleNotice && (
          <p className="mt-2 rounded-lg border border-[#DEC0B8] bg-[#FFF1ED] px-3 py-2 text-[11px] leading-snug text-[#57423C]">
            {googleNotice}
          </p>
        )}

        <div className="my-4 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#884F3E]">
          <span className="h-px flex-1 bg-[#DEC0B8]" />
          or continue with email
          <span className="h-px flex-1 bg-[#DEC0B8]" />
        </div>

        <div className="mb-3 grid grid-cols-2 rounded-lg border border-[#DEC0B8] bg-white p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-md py-1.5 ${
              mode === "register" ? "bg-[#973311] text-[#FFF8F6]" : "text-[#57423C]"
            }`}
          >
            Create account
          </button>
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-md py-1.5 ${
              mode === "login" ? "bg-[#973311] text-[#FFF8F6]" : "text-[#57423C]"
            }`}
          >
            Sign in
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          {mode === "register" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Your name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
              />
              <input
                type="text"
                placeholder="Shop / Business name"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
              />
            </div>
          )}
          <input
            type="email"
            required
            placeholder="you@business.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-[#DEC0B8] bg-white px-3 py-2 outline-none focus:border-[#973311]"
          />
          {error && <p className="text-[11px] font-bold text-[#973311]">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#973311] px-4 py-2.5 text-sm font-bold text-[#FFF8F6] hover:bg-[#B84A27] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "register" ? "Create my workspace & keep draft" : "Sign in & keep draft"}
          </button>
        </form>

        <div className="mt-3 flex items-center justify-between text-[11px] text-[#57423C]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#005C7A]" /> Isolated workspace DB
          </span>
          <button type="button" onClick={onClose} className="font-bold hover:text-[#241916]">
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}
