"""Integration health & adapter capabilities endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.adapters.registry import collect_integration_health
from app.core.config import get_settings
from app.core.deps import TenantContext, get_tenant_context
from app.schemas.api import IntegrationHealthOut

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("", response_model=list[IntegrationHealthOut])
def list_integrations(
    _ctx: TenantContext = Depends(get_tenant_context),
) -> list[IntegrationHealthOut]:
    settings = get_settings()
    return [
        IntegrationHealthOut(
            provider=h.provider,
            display_name=h.display_name,
            category=h.category,
            status=h.status,
            scopes=h.scopes,
            supported_actions=h.supported_actions,
            last_error=h.last_error,
            meta=h.meta,
            checked_at=h.checked_at,
        )
        for h in collect_integration_health(settings)
    ]
