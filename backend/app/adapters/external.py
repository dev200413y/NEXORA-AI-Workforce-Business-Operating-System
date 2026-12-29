"""Third-party connector adapters (Gmail, Calendar, Drive, Slack, Notion, GitHub, Shopify, etc.).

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
    scopes = [
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.compose",
        "https://www.googleapis.com/auth/gmail.send",
    ]
    supported_actions = ["list_messages", "read_thread", "create_draft", "send_email_approved"]
    missing_message = "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured."

    def _is_configured(self) -> bool:
        return self._settings.google_oauth_configured


class GoogleCalendarAdapter(_ExternalStubAdapter):
    provider = "google_calendar"
    display_name = "Google Calendar"
    category = "google_workspace"
    scopes = [
        "https://www.googleapis.com/auth/calendar.readonly",
        "https://www.googleapis.com/auth/calendar.events",
    ]
    supported_actions = ["list_events", "check_availability", "create_event_approved"]
    missing_message = "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured."

    def _is_configured(self) -> bool:
        return self._settings.google_oauth_configured


class GoogleDriveAdapter(_ExternalStubAdapter):
    provider = "google_drive"
    display_name = "Google Drive & Sheets"
    category = "google_workspace"
    scopes = [
        "https://www.googleapis.com/auth/drive.file",
        "https://www.googleapis.com/auth/spreadsheets",
    ]
    supported_actions = ["read_files", "export_gst_sheet", "sync_inventory_sheet"]
    missing_message = "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured."

    def _is_configured(self) -> bool:
        return self._settings.google_oauth_configured


class WhatsAppAdapter(_ExternalStubAdapter):
    provider = "whatsapp"
    display_name = "WhatsApp Business Cloud API"
    category = "communication"
    scopes = ["whatsapp_business_messaging (opt-in required)"]
    supported_actions = ["receive_webhook", "send_template_approved", "send_order_update"]
    missing_message = "WHATSAPP_ACCESS_TOKEN / PHONE_NUMBER_ID not configured."

    def _is_configured(self) -> bool:
        return self._settings.whatsapp_configured


class SlackAdapter(_ExternalStubAdapter):
    provider = "slack"
    display_name = "Slack"
    category = "communication"
    scopes = ["chat:write", "channels:read"]
    supported_actions = ["post_alert", "send_approval_ping", "daily_digest"]
    missing_message = "SLACK_BOT_TOKEN not configured."


class TelephonyAdapter(_ExternalStubAdapter):
    provider = "telephony"
    display_name = "Telephony / Calling"
    category = "voice"
    scopes = ["voice.inbound", "voice.outbound (approval-gated)"]
    supported_actions = ["handle_inbound_webhook", "queue_outbound_call"]
    missing_message = "TELEPHONY_PROVIDER / ACCOUNT_ID / AUTH_TOKEN not configured."

    def _is_configured(self) -> bool:
        return self._settings.telephony_configured


class RazorpayAdapter(_ExternalStubAdapter):
    provider = "razorpay"
    display_name = "Razorpay / UPI Links"
    category = "commerce"
    scopes = ["payments:read", "payment_links:write (approval-gated)"]
    supported_actions = ["create_payment_link", "check_settlements", "reconcile_invoice"]
    missing_message = "RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not configured."


class ShopifyAdapter(_ExternalStubAdapter):
    provider = "shopify"
    display_name = "Shopify / Store Sync"
    category = "commerce"
    scopes = ["read_products", "write_inventory", "read_orders"]
    supported_actions = ["sync_catalog", "fetch_orders", "update_stock"]
    missing_message = "SHOPIFY_STORE_DOMAIN / SHOPIFY_ACCESS_TOKEN not configured."


class NotionAdapter(_ExternalStubAdapter):
    provider = "notion"
    display_name = "Notion"
    category = "productivity"
    scopes = ["read_content", "insert_content"]
    supported_actions = ["sync_knowledge_base", "log_meeting_notes", "search_docs"]
    missing_message = "NOTION_API_KEY not configured."


class GitHubAdapter(_ExternalStubAdapter):
    provider = "github"
    display_name = "GitHub"
    category = "engineering"
    scopes = ["repo:read", "issues:write", "pull_requests:read"]
    supported_actions = ["list_issues", "create_issue_approved", "summarize_pr"]
    missing_message = "GITHUB_APP_TOKEN not configured."


class LinearAdapter(_ExternalStubAdapter):
    provider = "linear"
    display_name = "Linear / Jira"
    category = "engineering"
    scopes = ["issues:read", "issues:create"]
    supported_actions = ["create_ticket_from_voice", "list_open_bugs"]
    missing_message = "LINEAR_API_KEY not configured."


class CustomMCPAdapter(_ExternalStubAdapter):
    provider = "custom_mcp"
    display_name = "Custom MCP / Webhooks"
    category = "automation"
    scopes = ["mcp.tools.call", "webhook.dispatch (signed)"]
    supported_actions = ["register_mcp_server", "trigger_webhook", "call_custom_api"]
    missing_message = "Add any HTTPS MCP endpoint or signed webhook URL to extend NEXORA."
