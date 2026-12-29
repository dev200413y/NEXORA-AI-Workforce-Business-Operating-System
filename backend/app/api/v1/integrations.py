"""Integration health, connector registry & Google OAuth (Gmail / Calendar / Drive) endpoints."""

from __future__ import annotations

import base64
import uuid
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from typing import Any
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, Header, Query
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.registry import collect_integration_health
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.business import Product
from app.models.finance import Invoice
from app.models.governance import AuditLog, Integration
from app.models.vyapar import KhataEntry
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import IntegrationHealthOut

router = APIRouter(prefix="/integrations", tags=["integrations"])

_GOOGLE_SCOPES = [
    "openid",
    "email",
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.compose",
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/drive.file",
    "https://www.googleapis.com/auth/spreadsheets",
]
_GOOGLE_PROVIDERS = ("google_gmail", "google_calendar", "google_drive")


@router.get("", response_model=list[IntegrationHealthOut])
def list_integrations(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> list[IntegrationHealthOut]:
    """Return honest adapter status merged with per-workspace OAuth connections."""
    settings = get_settings()
    ws_rows = {
        row.provider: row
        for row in db.scalars(
            select(Integration).where(Integration.workspace_id == ctx.workspace.id)
        )
    }
    out: list[IntegrationHealthOut] = []
    for h in collect_integration_health(settings):
        ws_row = ws_rows.get(h.provider)
        status = h.status
        last_error = h.last_error
        meta = dict(h.meta or {})
        if ws_row and ws_row.status == "connected":
            status = "live"
            last_error = None
            meta.update(ws_row.config_meta_json or {})
            meta["connected"] = True
            meta.pop("access_token", None)
            meta.pop("refresh_token", None)
        out.append(
            IntegrationHealthOut(
                provider=h.provider,
                display_name=h.display_name,
                category=h.category,
                status=status,
                scopes=h.scopes,
                supported_actions=h.supported_actions,
                last_error=last_error,
                meta=meta,
                checked_at=ws_row.last_health_check_at or h.checked_at if ws_row else h.checked_at,
            )
        )
    return out


@router.get("/google/start")
def google_oauth_start(
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, Any]:
    """Start real Google OAuth 2.0 flow for Gmail, Calendar & Drive (server-signed state)."""
    settings = get_settings()
    if not settings.google_oauth_configured:
        raise NexoraError(
            "Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET & GOOGLE_REDIRECT_URI on the backend "
            "to enable live Gmail / Calendar / Drive OAuth.",
            status_code=503,
            code="google_oauth_not_configured",
        )
    state_payload = {
        "workspace_id": ctx.workspace.id,
        "user_id": ctx.user.id,
        "exp": datetime.now(UTC) + timedelta(minutes=12),
    }
    state = jwt.encode(state_payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    params = urlencode(
        {
            "client_id": settings.google_client_id.strip(),
            "redirect_uri": settings.google_redirect_uri.strip(),
            "response_type": "code",
            "scope": " ".join(_GOOGLE_SCOPES),
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )
    return {
        "auth_url": f"https://accounts.google.com/o/oauth2/v2/auth?{params}",
        "scopes": _GOOGLE_SCOPES,
        "redirect_uri": settings.google_redirect_uri.strip(),
    }


@router.get("/google/callback")
def google_oauth_callback(
    code: str = Query(default=""),
    state: str = Query(default=""),
    error: str = Query(default=""),
    db: Session = Depends(get_db),
) -> RedirectResponse:
    """Exchange Google OAuth code and persist connected Gmail/Calendar/Drive status."""
    settings = get_settings()
    app_redirect = f"{settings.app_url.rstrip('/')}/integrations"
    if error or not code or not state:
        return RedirectResponse(url=f"{app_redirect}?oauth=cancelled")
    try:
        decoded = jwt.decode(state, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        workspace_id = str(decoded["workspace_id"])
        user_id = str(decoded["user_id"])
    except Exception:
        return RedirectResponse(url=f"{app_redirect}?oauth=invalid_state")

    try:
        resp = httpx.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": settings.google_client_id.strip(),
                "client_secret": settings.google_client_secret.strip(),
                "redirect_uri": settings.google_redirect_uri.strip(),
                "grant_type": "authorization_code",
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        tokens = resp.json()
    except Exception:
        return RedirectResponse(url=f"{app_redirect}?oauth=exchange_failed")

    now = datetime.now(UTC)
    scope_str = str(tokens.get("scope") or "")
    has_refresh = bool(tokens.get("refresh_token"))
    meta = {
        "oauth_provider": "google",
        "connected_at": now.isoformat(),
        "has_refresh_token": has_refresh,
        "granted_scopes_count": len(scope_str.split()) if scope_str else len(_GOOGLE_SCOPES),
    }

    for prov, label, cat in (
        ("google_gmail", "Gmail (Google OAuth)", "communication"),
        ("google_calendar", "Google Calendar", "google_workspace"),
        ("google_drive", "Google Drive & Sheets", "google_workspace"),
    ):
        row = db.scalar(
            select(Integration).where(
                Integration.workspace_id == workspace_id,
                Integration.provider == prov,
            )
        )
        if not row:
            row = Integration(
                workspace_id=workspace_id,
                provider=prov,
                display_name=label,
                category=cat,
            )
            db.add(row)
        row.status = "connected"
        row.scopes_json = list(_GOOGLE_SCOPES)
        row.last_health_check_at = now
        row.last_error = None
        row.config_meta_json = meta

    db.add(
        AuditLog(
            workspace_id=workspace_id,
            actor_user_id=user_id,
            event_type="integration.google_connected",
            entity_type="integration",
            entity_id="google_workspace",
            metadata_json={"has_refresh_token": has_refresh},
        )
    )
    db.commit()
    return RedirectResponse(url=f"{app_redirect}?oauth=google_connected")


class FirebaseGoogleConnectIn(BaseModel):
    email: str | None = Field(default=None, max_length=160)
    scopes: list[str] = Field(default_factory=list)


@router.post("/google/firebase-connect")
def google_firebase_connect(
    payload: FirebaseGoogleConnectIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Record live Google Workspace OAuth grant completed via Firebase popup (no secret stored)."""
    if ctx.workspace.is_demo:
        raise NexoraError(
            "Please sign in with Google or your own account before connecting integrations.",
            status_code=403,
            code="auth_required_for_connect",
        )
    now = datetime.now(UTC)
    granted = payload.scopes or list(_GOOGLE_SCOPES)
    meta = {
        "oauth_provider": "google_firebase",
        "connected_email": payload.email or ctx.user.email,
        "connected_at": now.isoformat(),
        "granted_scopes_count": len(granted),
    }
    for prov, label, cat in (
        ("google_gmail", "Gmail (Google OAuth)", "communication"),
        ("google_calendar", "Google Calendar", "google_workspace"),
        ("google_drive", "Google Drive & Sheets", "google_workspace"),
    ):
        row = db.scalar(
            select(Integration).where(
                Integration.workspace_id == ctx.workspace.id,
                Integration.provider == prov,
            )
        )
        if not row:
            row = Integration(
                workspace_id=ctx.workspace.id,
                provider=prov,
                display_name=label,
                category=cat,
            )
            db.add(row)
        row.status = "connected"
        row.scopes_json = granted
        row.last_health_check_at = now
        row.last_error = None
        row.config_meta_json = meta
    db.add(
        AuditLog(
            workspace_id=ctx.workspace.id,
            actor_user_id=ctx.user.id,
            event_type="integration.google_connected",
            entity_type="integration",
            entity_id="google_workspace",
            metadata_json={"via": "firebase_popup", "email": meta["connected_email"]},
        )
    )
    db.commit()
    return {"ok": True, "connected": list(_GOOGLE_PROVIDERS), "email": meta["connected_email"]}


def _require_google_token(x_google_access_token: str | None) -> str:
    token = (x_google_access_token or "").strip()
    if not token:
        raise NexoraError(
            "Google session token missing or expired — click Reconnect Google on Connectors.",
            status_code=401,
            code="google_token_required",
        )
    return token


@router.get("/gmail/inbox")
def fetch_gmail_inbox(
    max_results: int = Query(default=6, ge=1, le=15),
    x_google_access_token: str | None = Header(default=None),
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, Any]:
    """Read real latest messages from the authenticated user's Gmail inbox (no mock data)."""
    del ctx
    g_token = _require_google_token(x_google_access_token)
    headers = {"Authorization": f"Bearer {g_token}"}
    try:
        list_resp = httpx.get(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages",
            params={"maxResults": max_results, "labelIds": "INBOX"},
            headers=headers,
            timeout=15.0,
        )
        if list_resp.status_code == 401:
            raise NexoraError(
                "Google token expired — please reconnect Gmail.",
                status_code=401,
                code="google_token_expired",
            )
        if list_resp.status_code == 403:
            raise NexoraError(
                "Gmail API is disabled or scope not granted. Enable Gmail API in Google Cloud.",
                status_code=403,
                code="gmail_scope_missing",
            )
        list_resp.raise_for_status()
        msg_refs = list_resp.json().get("messages") or []
    except NexoraError:
        raise
    except Exception as exc:
        raise NexoraError(f"Gmail API error: {type(exc).__name__}", status_code=502) from exc

    messages: list[dict[str, str]] = []
    for ref in msg_refs[:max_results]:
        mid = ref.get("id")
        if not mid:
            continue
        try:
            d_resp = httpx.get(
                f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{mid}",
                params={"format": "metadata", "metadataHeaders": ["From", "Subject", "Date"]},
                headers=headers,
                timeout=10.0,
            )
            if not d_resp.is_success:
                continue
            payload = d_resp.json()
            hdrs = {
                h.get("name", ""): h.get("value", "")
                for h in (payload.get("payload", {}).get("headers") or [])
            }
            messages.append(
                {
                    "id": str(mid),
                    "from": str(hdrs.get("From") or "Unknown"),
                    "subject": str(hdrs.get("Subject") or "(No subject)"),
                    "date": str(hdrs.get("Date") or ""),
                    "snippet": str(payload.get("snippet") or "")[:200],
                }
            )
        except Exception:
            continue

    return {"count": len(messages), "messages": messages}


class GmailSendIn(BaseModel):
    to_email: str = Field(min_length=5, max_length=200)
    subject: str = Field(min_length=1, max_length=240)
    body: str = Field(min_length=1, max_length=8000)
    approval_id: str | None = Field(default=None, max_length=100)


@router.post("/gmail/send")
def send_gmail_message(
    payload: GmailSendIn,
    x_google_access_token: str | None = Header(default=None),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Send a real email via the user's connected Google account (requires human click)."""
    if ctx.workspace.is_demo:
        raise NexoraError(
            "Sign in with your real Google account before sending emails.",
            status_code=403,
            code="auth_required_for_send",
        )
    to_addr = payload.to_email.strip()
    if "@" not in to_addr or " " in to_addr:
        raise NexoraError("Please provide a valid recipient email address.", status_code=400)
    g_token = _require_google_token(x_google_access_token)

    msg = EmailMessage()
    msg["To"] = to_addr
    msg["Subject"] = payload.subject.strip()
    if ctx.user.email:
        msg["From"] = ctx.user.email
    msg.set_content(payload.body.strip())
    raw_b64 = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")

    try:
        resp = httpx.post(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
            headers={"Authorization": f"Bearer {g_token}"},
            json={"raw": raw_b64},
            timeout=18.0,
        )
        if resp.status_code == 401:
            raise NexoraError(
                "Google token expired — please reconnect Gmail on Connectors.",
                status_code=401,
                code="google_token_expired",
            )
        if resp.status_code == 403:
            raise NexoraError(
                "Gmail send permission missing — click Reconnect Google on Connectors "
                "to grant 'gmail.send' access.",
                status_code=403,
                code="gmail_send_scope_missing",
            )
        resp.raise_for_status()
        sent = resp.json()
    except NexoraError:
        raise
    except Exception as exc:
        raise NexoraError(f"Gmail send error: {type(exc).__name__}", status_code=502) from exc

    repo = WorkspaceRepository(db, ctx.workspace.id)
    if payload.approval_id:
        approval = repo.get_approval(payload.approval_id)
        if approval and approval.status == "awaiting_approval":
            approval.status = "approved"
            approval.reviewed_by_user_id = ctx.user.id
            approval.reviewed_at = datetime.now(UTC)
            approval.resolution_note = f"Sent live via connected Gmail to {to_addr}."

    repo.record_ledger(
        run_id=f"gmail-{uuid.uuid4().hex[:8]}",
        agent_name="gmail_connector",
        action="gmail.send_email",
        permission_tier=3,
        status="verified",
        input_summary=f"To: {to_addr} | {payload.subject.strip()}",
        result_summary=f"Sent real email via Gmail to {to_addr}.",
        result_payload={
            "message_id": sent.get("id"),
            "thread_id": sent.get("threadId"),
            "to_email": to_addr,
            "subject": payload.subject.strip(),
            "external_executed": True,
        },
        verification_ref=f"gmail:{sent.get('id') or 'sent'}",
    )
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="integration.gmail_sent",
        entity_type="gmail_message",
        entity_id=str(sent.get("id") or "sent"),
        metadata={"to_email": to_addr, "subject": payload.subject.strip()},
    )
    db.commit()
    return {
        "ok": True,
        "message_id": sent.get("id"),
        "thread_id": sent.get("threadId"),
        "to_email": to_addr,
        "subject": payload.subject.strip(),
        "from_email": ctx.user.email,
    }


class CalendarEventIn(BaseModel):
    summary: str = Field(min_length=2, max_length=200)
    start_iso: str = Field(min_length=10, max_length=40)
    end_iso: str | None = Field(default=None, max_length=40)
    description: str = Field(default="", max_length=600)


@router.post("/calendar/event")
def create_calendar_event(
    payload: CalendarEventIn,
    x_google_access_token: str | None = Header(default=None),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Create a real event/reminder directly on the user's primary Google Calendar."""
    g_token = _require_google_token(x_google_access_token)
    try:
        start_dt = datetime.fromisoformat(payload.start_iso.replace("Z", "+00:00"))
        if start_dt.tzinfo is None:
            start_dt = start_dt.replace(tzinfo=UTC)
    except ValueError as exc:
        raise NexoraError("Invalid start_iso datetime format.", status_code=400) from exc

    if payload.end_iso:
        try:
            end_dt = datetime.fromisoformat(payload.end_iso.replace("Z", "+00:00"))
            if end_dt.tzinfo is None:
                end_dt = end_dt.replace(tzinfo=UTC)
        except ValueError:
            end_dt = start_dt + timedelta(minutes=30)
    else:
        end_dt = start_dt + timedelta(minutes=30)

    body = {
        "summary": payload.summary.strip(),
        "description": payload.description.strip() or f"Created via NEXORA ({ctx.workspace.name})",
        "start": {"dateTime": start_dt.isoformat()},
        "end": {"dateTime": end_dt.isoformat()},
    }
    try:
        resp = httpx.post(
            "https://www.googleapis.com/calendar/v3/calendars/primary/events",
            headers={"Authorization": f"Bearer {g_token}"},
            json=body,
            timeout=15.0,
        )
        if resp.status_code == 401:
            raise NexoraError(
                "Google token expired — please reconnect Google Calendar.",
                status_code=401,
                code="google_token_expired",
            )
        if resp.status_code == 403:
            raise NexoraError(
                "Calendar API is disabled or scope missing. Enable Calendar API in Google Cloud.",
                status_code=403,
                code="calendar_scope_missing",
            )
        resp.raise_for_status()
        ev = resp.json()
    except NexoraError:
        raise
    except Exception as exc:
        raise NexoraError(f"Calendar API error: {type(exc).__name__}", status_code=502) from exc

    db.add(
        AuditLog(
            workspace_id=ctx.workspace.id,
            actor_user_id=ctx.user.id,
            event_type="integration.calendar_event_created",
            entity_type="calendar_event",
            entity_id=str(ev.get("id") or "google"),
            metadata_json={"summary": payload.summary.strip()},
        )
    )
    db.commit()
    return {
        "ok": True,
        "id": ev.get("id"),
        "summary": ev.get("summary"),
        "html_link": ev.get("htmlLink"),
    }


@router.post("/sheets/export")
def export_to_google_sheet(
    x_google_access_token: str | None = Header(default=None),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Create a live Google Sheet containing real Invoices, Inventory & Party Khata rows."""
    g_token = _require_google_token(x_google_access_token)
    headers = {"Authorization": f"Bearer {g_token}"}
    title = f"{ctx.workspace.name} — NEXORA Live Export"
    try:
        create_resp = httpx.post(
            "https://sheets.googleapis.com/v4/spreadsheets",
            headers=headers,
            json={
                "properties": {"title": title},
                "sheets": [
                    {"properties": {"title": "Invoices"}},
                    {"properties": {"title": "Inventory"}},
                    {"properties": {"title": "Khata"}},
                ],
            },
            timeout=18.0,
        )
        if create_resp.status_code == 401:
            raise NexoraError(
                "Google token expired — please reconnect Google Drive & Sheets.",
                status_code=401,
                code="google_token_expired",
            )
        if create_resp.status_code == 403:
            raise NexoraError(
                "Google Sheets API is disabled or scope missing. "
                "Enable Google Sheets API in Google Cloud Console.",
                status_code=403,
                code="sheets_scope_missing",
            )
        create_resp.raise_for_status()
        sheet = create_resp.json()
        spreadsheet_id = str(sheet["spreadsheetId"])
        spreadsheet_url = str(sheet["spreadsheetUrl"])
    except NexoraError:
        raise
    except Exception as exc:
        raise NexoraError(f"Sheets API error: {type(exc).__name__}", status_code=502) from exc

    invoices = list(
        db.scalars(select(Invoice).where(Invoice.workspace_id == ctx.workspace.id).limit(200))
    )
    products = list(
        db.scalars(select(Product).where(Product.workspace_id == ctx.workspace.id).limit(300))
    )
    khata = list(
        db.scalars(select(KhataEntry).where(KhataEntry.workspace_id == ctx.workspace.id).limit(300))
    )

    data_ranges = [
        {
            "range": "Invoices!A1",
            "values": [
                ["Invoice #", "Customer", "Status", "Subtotal", "GST", "Total"],
                *[
                    [
                        i.invoice_number,
                        i.customer_name,
                        i.status,
                        float(i.subtotal_inr or 0),
                        float(i.tax_inr or 0),
                        float(i.total_inr or 0),
                    ]
                    for i in invoices
                ],
            ],
        },
        {
            "range": "Inventory!A1",
            "values": [
                ["SKU", "Name", "Category", "Price (INR)", "Stock Qty", "Unit", "Expiry"],
                *[
                    [
                        p.sku,
                        p.name,
                        p.category,
                        float(p.unit_price_inr or 0),
                        p.stock_qty,
                        p.unit,
                        p.expiry_date or "",
                    ]
                    for p in products
                ],
            ],
        },
        {
            "range": "Khata!A1",
            "values": [
                ["Party", "Role", "Type", "Amount (INR)", "Note"],
                *[
                    [
                        k.party_name,
                        k.party_type,
                        k.entry_type,
                        float(k.amount_inr or 0),
                        k.note or "",
                    ]
                    for k in khata
                ],
            ],
        },
    ]
    upd_resp = httpx.post(
        f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values:batchUpdate",
        headers=headers,
        json={"valueInputOption": "USER_ENTERED", "data": data_ranges},
        timeout=18.0,
    )
    upd_resp.raise_for_status()

    db.add(
        AuditLog(
            workspace_id=ctx.workspace.id,
            actor_user_id=ctx.user.id,
            event_type="integration.sheet_exported",
            entity_type="google_sheet",
            entity_id=spreadsheet_id,
            metadata_json={"invoices": len(invoices), "products": len(products)},
        )
    )
    db.commit()
    return {
        "ok": True,
        "spreadsheet_id": spreadsheet_id,
        "spreadsheet_url": spreadsheet_url,
        "counts": {"invoices": len(invoices), "products": len(products), "khata": len(khata)},
    }


@router.post("/{provider}/disconnect")
def disconnect_integration(
    provider: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Disconnect a workspace-level connector cleanly and record an audit log entry."""
    targets = _GOOGLE_PROVIDERS if provider in _GOOGLE_PROVIDERS else (provider,)
    now = datetime.now(UTC)
    for prov in targets:
        row = db.scalar(
            select(Integration).where(
                Integration.workspace_id == ctx.workspace.id,
                Integration.provider == prov,
            )
        )
        if row:
            row.status = "disconnected"
            row.last_health_check_at = now
            row.config_meta_json = {}
    db.add(
        AuditLog(
            workspace_id=ctx.workspace.id,
            actor_user_id=ctx.user.id,
            event_type="integration.disconnected",
            entity_type="integration",
            entity_id=provider,
            metadata_json={"targets": list(targets)},
        )
    )
    db.commit()
    return {"ok": True, "disconnected": list(targets)}
