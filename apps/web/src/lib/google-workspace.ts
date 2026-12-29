"use client";

import { apiRequest, ApiError, setStoredToken } from "@/lib/api";
import { connectGoogleWorkspaceFirebase } from "@/lib/firebase";
import type { AuthSession } from "@/lib/types";

const GOOGLE_TOKEN_KEY = "nexora_google_token";

export function getGoogleAccessToken(): string {
  try {
    return window.sessionStorage.getItem(GOOGLE_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setGoogleAccessToken(token: string): void {
  try {
    if (token) window.sessionStorage.setItem(GOOGLE_TOKEN_KEY, token);
    else window.sessionStorage.removeItem(GOOGLE_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

/** Returns existing short-lived sessionStorage Google OAuth token or opens popup once. */
export async function ensureGoogleAccessToken(forceReconnect = false): Promise<string> {
  if (!forceReconnect) {
    const existing = getGoogleAccessToken();
    if (existing) return existing;
  }
  const grant = await connectGoogleWorkspaceFirebase();
  setGoogleAccessToken(grant.accessToken);
  try {
    await apiRequest("/api/v1/integrations/google/firebase-connect", {
      method: "POST",
      body: JSON.stringify({ email: grant.email, scopes: grant.scopes }),
    });
  } catch (err) {
    // Auto-heal stale session (e.g. after ECS SQLite restart) by exchanging verified Firebase ID token
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      try {
        const session = await apiRequest<AuthSession>("/api/v1/auth/firebase", {
          method: "POST",
          body: JSON.stringify({ id_token: grant.idToken }),
        });
        setStoredToken(session.access_token);
        await apiRequest("/api/v1/integrations/google/firebase-connect", {
          method: "POST",
          body: JSON.stringify({ email: grant.email, scopes: grant.scopes }),
        });
      } catch {
        // Still usable immediately with the fresh short-lived OAuth token
      }
    }
  }
  return grant.accessToken;
}

/**
 * Parses natural English / Hinglish due labels ("kal subah 10 baje", "tomorrow 5 pm",
 * "today 6:30 pm", "in 15 min") into an IST (+05:30) ISO timestamp for Google Calendar.
 */
export function parseDueLabelToIso(dueLabel: string): string {
  const raw = (dueLabel || "").toLowerCase().trim();
  const now = new Date();

  // Relative minutes/hours ("in 10 min", "15 min baad", "in 2 hours")
  const relMin = raw.match(/(\d+)\s*(?:min|minute|minutes|m)\b/);
  if (relMin && (raw.includes("in ") || raw.includes("baad") || raw.includes("after"))) {
    return new Date(now.getTime() + Number(relMin[1]) * 60_000).toISOString();
  }
  const relHr = raw.match(/(\d+)\s*(?:hr|hrs|hour|hours|ghante)\b/);
  if (relHr && (raw.includes("in ") || raw.includes("baad") || raw.includes("after"))) {
    return new Date(now.getTime() + Number(relHr[1]) * 3_600_000).toISOString();
  }

  // Compute target calendar day in IST (UTC+05:30)
  const istOffsetMs = 5.5 * 3_600_000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  let year = istNow.getUTCFullYear();
  let month = istNow.getUTCMonth();
  let day = istNow.getUTCDate();

  if (/\b(tomorrow|kal|tmrw)\b/.test(raw)) {
    const tmr = new Date(Date.UTC(year, month, day + 1));
    year = tmr.getUTCFullYear();
    month = tmr.getUTCMonth();
    day = tmr.getUTCDate();
  } else if (/\b(parso|day after)\b/.test(raw)) {
    const da = new Date(Date.UTC(year, month, day + 2));
    year = da.getUTCFullYear();
    month = da.getUTCMonth();
    day = da.getUTCDate();
  }

  let hour = 10;
  let minute = 0;
  const timeMatch = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje)?/);
  if (timeMatch) {
    hour = Number(timeMatch[1]);
    minute = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const suffix = timeMatch[3] || "";
    if (suffix === "pm" && hour < 12) hour += 12;
    else if (suffix === "am" && hour === 12) hour = 0;
    else if (
      (suffix === "baje" || !suffix) &&
      hour >= 1 &&
      hour <= 7 &&
      /\b(shaam|evening|raat|night|dopahar|afternoon)\b/.test(raw)
    ) {
      hour += 12;
    } else if (/\b(shaam|evening|raat|night)\b/.test(raw) && hour < 12) {
      hour += 12;
    }
  } else if (/\b(shaam|evening)\b/.test(raw)) {
    hour = 18;
  } else if (/\b(raat|night)\b/.test(raw)) {
    hour = 21;
  } else if (/\b(dopahar|afternoon)\b/.test(raw)) {
    hour = 14;
  }

  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const hh = String(Math.min(23, Math.max(0, hour))).padStart(2, "0");
  const min = String(Math.min(59, Math.max(0, minute))).padStart(2, "0");
  return `${year}-${mm}-${dd}T${hh}:${min}:00+05:30`;
}

export async function createCalendarReminder(params: {
  summary: string;
  dueLabel: string;
  description?: string;
}): Promise<{ ok: boolean; html_link?: string; summary?: string }> {
  const token = await ensureGoogleAccessToken(false);
  return apiRequest("/api/v1/integrations/calendar/event", {
    method: "POST",
    headers: { "X-Google-Access-Token": token },
    body: JSON.stringify({
      summary: params.summary,
      start_iso: parseDueLabelToIso(params.dueLabel),
      description: params.description || "Scheduled via NEXORA Voice Studio",
    }),
  });
}

export async function sendGmailMessage(params: {
  toEmail: string;
  subject: string;
  body: string;
  approvalId?: string;
}): Promise<{ ok: boolean; message_id?: string; to_email: string; from_email?: string }> {
  const token = await ensureGoogleAccessToken(false);
  return apiRequest("/api/v1/integrations/gmail/send", {
    method: "POST",
    headers: { "X-Google-Access-Token": token },
    body: JSON.stringify({
      to_email: params.toEmail,
      subject: params.subject,
      body: params.body,
      approval_id: params.approvalId,
    }),
  });
}
