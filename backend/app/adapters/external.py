"""Third-party connector stubs (Gmail, Calendar, Telephony, WhatsApp).

Explicitly report disconnected/not_configured states when OAuth or provider credentials
are missing — never pretend a third-party action succeeded.
"""

from __future__ import annotations

from typing import Any

from app.adapters.base import AdapterHealth
from app.core.config import Settings
from app.core.errors import NexoraError


class _ExternalStubAdapter:
    provider: str
    display_name: str
    category: str
    scopes: list[str]
    supported_actions: list[str]
    missing_message: str

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def _is_configured(self) -> bool:
        return False

    def connect(self) -> AdapterHealth:
        return self.health_check()

    def disconnect(self) -> AdapterHealth:
        return AdapterHealth(
            provider=self.provider,
            display_name=self.display_name,
            category=self.category,
            status="disconnected",
            scopes=self.scopes,
            supported_actions=self.supported_actions,
        )

    def health_check(self) -> AdapterHealth:
        configured = self._is_configured()
        return AdapterHealth(
            provider=self.provider,
            display_name=self.display_name,
            category=self.category,
            status="demo" if configured else "not_configured",
            scopes=self.scopes,
            supported_actions=self.supported_actions,
            last_error=None if configured else self.missing_message,
        )

    def list_capabilities(self) -> list[str]:
        return list(self.supported_actions)

    def execute(self, action: str, _payload: dict[str, Any]) -> dict[str, Any]:
        raise NexoraError(
            f"{self.display_name} cannot execute '{action}': {self.missing_message}",
            status_code=503,
            code="integration_not_configured",
        )

    def verify(self, action_id: str) -> dict[str, Any]:
        return {"provider": self.provider, "action_id": action_id, "verified": False}


class GmailAdapter(_ExternalStubAdapter):
    provider = "google_gmail"
    display_name = "Gmail (Google OAuth)"
    category = "communication"
    scopes = ["gmail.readonly", "gmail.compose", "gmail.send (approval-gated)"]
    supported_actions = ["list_messages", "create_draft", "send_email_approved"]
    missing_message = "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured."

    def _is_configured(self) -> bool:
        return self._settings.google_oauth_configured


class GoogleCalendarAdapter(_ExternalStubAdapter):
    provider = "google_calendar"
    display_name = "Google Calendar"
    category = "productivity"
    scopes = ["calendar.readonly", "calendar.events (approval-gated)"]
    supported_actions = ["list_events", "check_availability", "create_event_approved"]
    missing_message = "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured."

    def _is_configured(self) -> bool:
        return self._settings.google_oauth_configured


class TelephonyAdapter(_ExternalStubAdapter):
    provider = "telephony"
    display_name = "Telephony / Calling"
    category = "voice"
    scopes = ["voice.inbound", "voice.outbound (approval-gated)"]
    supported_actions = ["handle_inbound_webhook", "queue_outbound_call"]
    missing_message = "TELEPHONY_PROVIDER / ACCOUNT_ID / AUTH_TOKEN not configured."

    def _is_configured(self) -> bool:
        return self._settings.telephony_configured


class WhatsAppAdapter(_ExternalStubAdapter):
    provider = "whatsapp"
    display_name = "WhatsApp Business Cloud API"
    category = "communication"
    scopes = ["whatsapp_business_messaging (opt-in required)"]
    supported_actions = ["receive_webhook", "send_template_approved"]
    missing_message = "WHATSAPP_ACCESS_TOKEN / PHONE_NUMBER_ID not configured."

    def _is_configured(self) -> bool:
        return self._settings.whatsapp_configured
