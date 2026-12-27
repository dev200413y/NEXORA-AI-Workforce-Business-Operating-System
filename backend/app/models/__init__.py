"""Aggregate ORM exports so Alembic metadata discovers every table."""

from app.core.db import Base
from app.models.agent import AgentRun, Conversation, Message
from app.models.business import Activity, Customer, Lead, Product, SupportTicket
from app.models.creator import BrandProfile, ContentPack, VoiceInteraction
from app.models.finance import Invoice, InvoiceItem
from app.models.governance import AgentWorkLedger, Approval, AuditLog, Integration
from app.models.tasks import ActionTask
from app.models.tenancy import Organization, User, Workspace, WorkspaceMember
from app.models.vyapar import KhataEntry, KnowledgeChunk, KnowledgeDoc, StoreConfig

__all__ = [
    "ActionTask",
    "Activity",
    "AgentRun",
    "AgentWorkLedger",
    "Approval",
    "AuditLog",
    "Base",
    "BrandProfile",
    "ContentPack",
    "Conversation",
    "Customer",
    "Integration",
    "Invoice",
    "InvoiceItem",
    "KhataEntry",
    "KnowledgeChunk",
    "KnowledgeDoc",
    "Lead",
    "Message",
    "Organization",
    "Product",
    "StoreConfig",
    "SupportTicket",
    "User",
    "VoiceInteraction",
    "Workspace",
    "WorkspaceMember",
]
