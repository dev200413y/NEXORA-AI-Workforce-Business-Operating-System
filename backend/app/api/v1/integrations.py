"""Integration health, connector registry & Google OAuth (Gmail / Calendar / Drive) endpoints."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, Query
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.registry import collect_integration_health
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.governance import AuditLog, Integration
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
