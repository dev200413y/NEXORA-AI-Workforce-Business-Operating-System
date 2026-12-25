"""Standard connector protocol shared by all NEXORA external & AI adapters."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal, Protocol

AdapterStatus = Literal["live", "demo", "disconnected", "expired", "not_configured", "error"]


@dataclass(frozen=True)
class AdapterHealth:
    provider: str
    display_name: str
    category: str
    status: AdapterStatus
    scopes: list[str] = field(default_factory=list)
    supported_actions: list[str] = field(default_factory=list)
    rate_limit_hint: str | None = None
    last_error: str | None = None
    meta: dict[str, Any] = field(default_factory=dict)
    checked_at: datetime = field(default_factory=lambda: datetime.now(UTC))


class ConnectorAdapter(Protocol):
    provider: str
    display_name: str
    category: str

    def connect(self) -> AdapterHealth: ...
    def disconnect(self) -> AdapterHealth: ...
    def health_check(self) -> AdapterHealth: ...
    def list_capabilities(self) -> list[str]: ...
    def execute(self, action: str, payload: dict[str, Any]) -> dict[str, Any]: ...
    def verify(self, action_id: str) -> dict[str, Any]: ...
