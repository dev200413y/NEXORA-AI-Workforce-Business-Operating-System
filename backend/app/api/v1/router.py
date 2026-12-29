"""API v1 router aggregation."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import (
    agent,
    approvals,
    auth,
    builder,
    cowork,
    creator,
    crm,
    finance,
    integrations,
    inventory,
    knowledge,
    overview,
    samvaad,
    studio,
    toolkit,
    voice,
    vyapar,
)

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(auth.router)
api_v1_router.include_router(overview.router)
api_v1_router.include_router(inventory.router)
api_v1_router.include_router(crm.router)
api_v1_router.include_router(approvals.router)
api_v1_router.include_router(integrations.router)
api_v1_router.include_router(agent.router)
api_v1_router.include_router(creator.router)
api_v1_router.include_router(voice.router)
api_v1_router.include_router(finance.router)
api_v1_router.include_router(studio.router)
api_v1_router.include_router(samvaad.router)
api_v1_router.include_router(cowork.router)
api_v1_router.include_router(builder.router)
api_v1_router.include_router(vyapar.router)
api_v1_router.include_router(knowledge.router)
api_v1_router.include_router(toolkit.router)
