"""Ask NEXORA chat, conversation history, and durable agent run endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.agents.orchestrator import run_orchestrator
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.agent import AgentRun, Conversation, Message
from app.schemas.api import (
    AgentChatRequest,
    AgentChatResponse,
    AgentRunOut,
    ConversationDetailOut,
    ConversationOut,
    MessageOut,
    PaginatedOut,
)

router = APIRouter(prefix="/agent", tags=["agent"])


@router.post("/chat", response_model=AgentChatResponse)
def agent_chat(
    payload: AgentChatRequest,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> AgentChatResponse:
    run, conversation, assistant_msg = run_orchestrator(
        prompt=payload.prompt.strip(),
        context_scope=payload.context_scope,
        conversation_id=payload.conversation_id,
        ctx=ctx,
        db=db,
    )
    return AgentChatResponse(
        conversation=ConversationOut.model_validate(conversation),
        run=AgentRunOut.model_validate(run),
        message=MessageOut.model_validate(assistant_msg),
    )


@router.get("/conversations", response_model=PaginatedOut[ConversationOut])
def list_conversations(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[ConversationOut]:
    base = select(Conversation).where(Conversation.workspace_id == ctx.workspace.id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    items = list(
        db.scalars(base.order_by(Conversation.updated_at.desc()).limit(limit).offset(offset))
    )
    return PaginatedOut[ConversationOut](
        items=[ConversationOut.model_validate(item) for item in items],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation(
    conversation_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> ConversationDetailOut:
    conversation = db.scalar(
        select(Conversation).where(
            Conversation.id == conversation_id,
            Conversation.workspace_id == ctx.workspace.id,
        )
    )
    if not conversation:
        raise NexoraError("Conversation not found.", status_code=404, code="not_found")
    messages = list(
        db.scalars(
            select(Message)
            .where(
                Message.conversation_id == conversation.id,
                Message.workspace_id == ctx.workspace.id,
            )
            .order_by(Message.created_at.asc())
        )
    )
    return ConversationDetailOut(
        conversation=ConversationOut.model_validate(conversation),
        messages=[MessageOut.model_validate(m) for m in messages],
    )


@router.get("/runs", response_model=PaginatedOut[AgentRunOut])
def list_agent_runs(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[AgentRunOut]:
    base = select(AgentRun).where(AgentRun.workspace_id == ctx.workspace.id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    items = list(db.scalars(base.order_by(AgentRun.created_at.desc()).limit(limit).offset(offset)))
    return PaginatedOut[AgentRunOut](
        items=[AgentRunOut.model_validate(item) for item in items],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.get("/runs/{run_id}", response_model=AgentRunOut)
def get_agent_run(
    run_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> AgentRunOut:
    run = db.scalar(
        select(AgentRun).where(
            AgentRun.id == run_id,
            AgentRun.workspace_id == ctx.workspace.id,
        )
    )
    if not run:
        raise NexoraError("Agent run not found.", status_code=404, code="not_found")
    return AgentRunOut.model_validate(run)
