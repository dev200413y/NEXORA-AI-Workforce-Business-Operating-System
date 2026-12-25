"""Server-validated authentication & tenant context dependencies."""

from __future__ import annotations

from dataclasses import dataclass

import jwt
from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import NexoraError
from app.core.security import decode_access_token
from app.models.tenancy import User, Workspace, WorkspaceMember


@dataclass(frozen=True)
class TenantContext:
    user: User
    workspace: Workspace
    role: str


def _extract_token(request: Request) -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header.removeprefix("Bearer ").strip()
        if token:
            return token
    settings = get_settings()
    cookie_token = request.cookies.get(settings.session_cookie_name)
    if cookie_token:
        return cookie_token
    return None


def get_tenant_context(
    request: Request,
    db: Session = Depends(get_db),
) -> TenantContext:
    """Resolve authenticated user and workspace strictly from server-verified JWT + DB membership.

    Never trusts client-supplied tenant_id/workspace_id headers, query params, or bodies.
    """
    token = _extract_token(request)
    if not token:
        raise NexoraError(
            "Authentication required.",
            status_code=401,
            code="unauthorized",
        )
    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError as exc:
        raise NexoraError(
            "Session expired. Please sign in again.",
            status_code=401,
            code="token_expired",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise NexoraError(
            "Invalid authentication token.",
            status_code=401,
            code="invalid_token",
        ) from exc

    user_id = str(payload["sub"])
    workspace_id = str(payload["ws"])

    row = db.execute(
        select(User, Workspace, WorkspaceMember)
        .join(WorkspaceMember, WorkspaceMember.user_id == User.id)
        .join(Workspace, Workspace.id == WorkspaceMember.workspace_id)
        .where(
            User.id == user_id,
            User.is_active.is_(True),
            Workspace.id == workspace_id,
        )
    ).first()

    if row is None:
        raise NexoraError(
            "Workspace membership not found or access revoked.",
            status_code=403,
            code="forbidden",
        )

    user, workspace, membership = row
    return TenantContext(user=user, workspace=workspace, role=membership.role)


def require_roles(*allowed_roles: str):
    """Return a dependency enforcing workspace role authorization."""

    def _checker(ctx: TenantContext = Depends(get_tenant_context)) -> TenantContext:
        if ctx.role not in allowed_roles:
            raise NexoraError(
                f"Action requires one of roles: {', '.join(allowed_roles)}.",
                status_code=403,
                code="permission_denied",
            )
        return ctx

    return _checker
