"use client";

import React, { useEffect, useState } from "react";
import { CalendarPlus, CheckCircle2, ExternalLink, Loader2, Mail, PhoneCall } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { createCalendarReminder, sendGmailMessage } from "@/lib/google-workspace";

export interface ActionDraftShape {
  title: string;
  task_type: "task" | "follow_up" | "reminder" | "gmail_draft";
  due_label: string;
  priority: "low" | "medium" | "high";
  contact_hint: string;
  email_to: string;
  email_subject: string;
  email_body: string;
  raw_prompt?: string;
}

/**
 * Picks ONLY the relevant action UI for a draft so a pure Calendar reminder never shows a
 * "Call me" box below it, and a "calendar pe nahi, mujhe call karo" request never shows
 * "Add to Google Calendar".
 */
function classifyActionButtons(draft: ActionDraftShape): "gmail" | "call" | "calendar" | "both" {
  if (draft.task_type === "gmail_draft") return "gmail";
  const titleLow = (draft.title || "").toLowerCase();
  const promptLow = (draft.raw_prompt || "").toLowerCase();
  const combined = `${titleLow} ${promptLow}`;

  const negatesCalendar =
    /calendar\s*(?:pe|par|mein|me|on)?\s*(?:nahi|nhi|na|mat|don'?t|not)|not\s+(?:on|in)\s+(?:google\s*)?calendar|without\s+calendar|no\s+calendar|कैलेंडर\s*(?:पे|पर|में)?\s*नहीं/.test(
      promptLow
    );
  const negatesCall =
    /(?:call|phone|कॉल|फोन)\s*(?:nahi|nhi|mat|don'?t|not|नहीं)/.test(promptLow);

  const isCallTitle =
    /\b(phone call|call reminder|call to|call on|call me)\b/.test(titleLow);
  const mentionsCall =
    isCallTitle ||
    /\b(call me|ring me|phone me|mujhe call|call kar|phone kar|call lagao|call karke|schedule a call|call on|call at)\b/.test(
      promptLow
    ) ||
    /कॉल\s*कर|फोन\s*कर|मुझे\s*कॉल/.test(combined);

  const mentionsCalendar =
    !negatesCalendar &&
    (/\b(google calendar|calendar|meeting|appointment|event|schedule|slot)\b/.test(combined) ||
      /कैलेंडर|मीटिंग/.test(combined));

  if (mentionsCall && !negatesCall && mentionsCalendar && !isCallTitle) {
    return "both";
  }
  if (mentionsCall && !negatesCall) {
    return "call";
  }
  return "calendar";
}

interface LiveActionButtonsProps {
  draft: ActionDraftShape;
  compact?: boolean;
  onStatus?: (msg: string) => void;
}

export function LiveActionButtons({ draft, compact = false, onStatus }: LiveActionButtonsProps) {
  const [phone, setPhone] = useState("");
  const [emailTo, setEmailTo] = useState(draft.email_to || "");
  const [busy, setBusy] = useState<"calendar" | "call" | "gmail" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [calLink, setCalLink] = useState<string | null>(null);
  const [showExtraCall, setShowExtraCall] = useState(false);

  useEffect(() => {
    setEmailTo(draft.email_to || "");
    setMsg(null);
    setErr(null);
    setCalLink(null);
    setShowExtraCall(false);
  }, [draft.title, draft.email_to]);

  useEffect(() => {
    const hintDigits = (draft.contact_hint || "").replace(/\D/g, "");
    if (hintDigits.length >= 10 && hintDigits.length <= 12) {
      setPhone(hintDigits.slice(-10));
      return;
    }
    try {
      const saved = window.localStorage.getItem("nexora_user_phone") || "";
      if (saved) setPhone(saved);
    } catch {
      // Ignore storage errors
    }
  }, [draft.contact_hint]);

  const actionMode = classifyActionButtons(draft);
  const showGmail = actionMode === "gmail";
  const showCalendar = actionMode === "calendar" || actionMode === "both";
  const showCall = actionMode === "call" || actionMode === "both" || showExtraCall;

  const handleCalendar = async () => {
    setBusy("calendar");
    setErr(null);
    setMsg(null);
    try {
      const res = await createCalendarReminder({
        summary: draft.title,
        dueLabel: draft.due_label || "Today",
        description: `Priority: ${draft.priority}${draft.contact_hint ? ` · Contact: ${draft.contact_hint}` : ""}`,
      });
      setCalLink(res.html_link || null);
      const text = `Added to Google Calendar (${draft.due_label})!`;
      setMsg(text);
      onStatus?.(text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not add event to Google Calendar.");
    } finally {
      setBusy(null);
    }
  };

  const handleCallMe = async () => {
    const clean = phone.trim();
    if (!clean) {
      setErr("Enter your phone number (e.g. 9876543210) first.");
      return;
    }
    try {
      window.localStorage.setItem("nexora_user_phone", clean);
    } catch {
      // Ignore storage errors
    }
    setBusy("call");
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string }>("/api/v1/samvaad/call-me", {
        method: "POST",
        body: JSON.stringify({
          phone_number: clean,
          reminder_text: draft.title,
          due_label: draft.due_label || "Now",
        }),
      });
      setMsg(res.message);
      onStatus?.(res.message);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not trigger phone call.");
    } finally {
      setBusy(null);
    }
  };

  const handleSendGmail = async () => {
    const to = emailTo.trim();
    if (!to || !to.includes("@")) {
      setErr("Enter recipient email address first.");
      return;
    }
    setBusy("gmail");
    setErr(null);
    setMsg(null);
    try {
      const res = await sendGmailMessage({
        toEmail: to,
        subject: draft.email_subject || draft.title,
        body: draft.email_body || draft.title,
      });
      const text = `Email sent from ${res.from_email || "your Gmail"} → ${res.to_email}!`;
      setMsg(text);
      onStatus?.(text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not send Gmail.");
    } finally {
      setBusy(null);
    }
  };

  const surfaceCls = compact
    ? "space-y-1.5 rounded-xl border border-white/15 bg-black/25 p-2 text-white"
    : "space-y-2 rounded-xl border bg-canvas p-3 text-ink";
  const inputCls = compact
    ? "min-w-0 flex-1 rounded-full border border-white/25 bg-black/30 px-2.5 py-1 text-[10px] text-white placeholder:text-white/50 outline-none"
    : "min-w-0 flex-1 rounded-full border bg-surface px-3 py-1.5 text-xs text-ink outline-none";

  return (
    <div className={surfaceCls}>
      {showGmail ? (
        <div className="space-y-1.5">
          {(draft.email_subject || draft.email_body) && (
            <div
              className={`rounded-lg p-2 text-[11px] leading-snug ${
                compact ? "bg-white/10 text-white" : "border bg-surface text-ink"
              }`}
            >
              {draft.email_subject && (
                <p className="font-bold">Subject: {draft.email_subject}</p>
              )}
              {draft.email_body && (
                <p className="mt-1 whitespace-pre-wrap opacity-90">{draft.email_body}</p>
              )}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="recipient@example.com"
              className={inputCls}
            />
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleSendGmail()}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D94E2A] px-3 py-1.5 text-[10px] font-bold text-white hover:opacity-95 disabled:opacity-50"
            >
              {busy === "gmail" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Mail className="h-3 w-3" />
              )}
              Send via Gmail
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {showCalendar && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleCalendar()}
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold transition disabled:opacity-50 ${
                compact
                  ? "bg-sky-500 text-white hover:bg-sky-400"
                  : "border border-sky-600/30 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
              }`}
            >
              {busy === "calendar" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <CalendarPlus className="h-3 w-3" />
              )}
              Add to Google Calendar ({draft.due_label || "Today"})
            </button>
          )}
          {showCall && (
            <div className="flex items-center gap-1.5">
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Your mobile e.g. 9876543210"
                className={inputCls}
              />
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleCallMe()}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy === "call" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <PhoneCall className="h-3 w-3" />
                )}
                Call me
              </button>
            </div>
          )}
          {!showCall && (
            <button
              type="button"
              onClick={() => setShowExtraCall(true)}
              className="inline-flex items-center gap-1 text-[10px] font-semibold opacity-70 transition hover:opacity-100"
            >
              <PhoneCall className="h-2.5 w-2.5" /> Also ring my phone?
            </button>
          )}
        </div>
      )}

      {msg && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-emerald-500">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          <span>{msg}</span>
          {calLink && (
            <a
              href={calLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-sky-400 underline"
            >
              Open <ExternalLink className="h-2.5 w-2.5" />
            </a>
          )}
        </div>
      )}
      {err && <p className="text-[10px] font-medium text-rose-400">{err}</p>}
    </div>
  );
}
