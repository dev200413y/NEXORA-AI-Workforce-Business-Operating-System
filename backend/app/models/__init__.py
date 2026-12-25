"""Aggregate ORM exports so Alembic metadata discovers every table."""

from app.core.db import Base
from app.models.agent import AgentRun, Conversation, Message
from app.models.business import Activity, Customer, Lead, Product, SupportTicket
from app.models.governance import AgentWorkLedger, Approval, AuditLog, Integration
from app.models.tenancy import Organization, User, Workspace, WorkspaceMember

__all__ = [
    "Activity",
    "AgentRun",
    "AgentWorkLedger",
    "Approval",
    "AuditLog",
    "Base",
    "Conversation",
    "Customer",
    "Integration",
    "Lead",
    "Message",
    "Organization",
    "Product",
    "SupportTicket",
    "User",
    "Workspace",
    "WorkspaceMember",
]
