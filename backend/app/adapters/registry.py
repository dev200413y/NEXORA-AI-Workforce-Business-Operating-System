"""Registry of all registered NEXORA adapters."""

from __future__ import annotations

from app.adapters.base import AdapterHealth, ConnectorAdapter
from app.adapters.external import (
    CustomMCPAdapter,
    GitHubAdapter,
    GmailAdapter,
    GoogleCalendarAdapter,
    GoogleDriveAdapter,
    LinearAdapter,
    NotionAdapter,
    RazorpayAdapter,
    ShopifyAdapter,
    SlackAdapter,
    TelephonyAdapter,
    WhatsAppAdapter,
)
from app.adapters.sarvam import (
    SarvamDictateAdapter,
    SarvamDocumentAIAdapter,
    SarvamLLMAdapter,
    SarvamManagedAgentsAdapter,
    SarvamPrismAdapter,
    SarvamSTTAdapter,
    SarvamTranslateAdapter,
    SarvamTTSAdapter,
    SarvamVoiceCloneAdapter,
)
from app.core.config import Settings


def build_adapters(settings: Settings) -> list[ConnectorAdapter]:
    return [
        SarvamLLMAdapter(settings),
        SarvamManagedAgentsAdapter(settings),
        SarvamPrismAdapter(settings),
        SarvamSTTAdapter(settings),
        SarvamDictateAdapter(settings),
        SarvamTTSAdapter(settings),
        SarvamVoiceCloneAdapter(settings),
        SarvamTranslateAdapter(settings),
        SarvamDocumentAIAdapter(settings),
        GmailAdapter(settings),
        GoogleCalendarAdapter(settings),
        GoogleDriveAdapter(settings),
        WhatsAppAdapter(settings),
        SlackAdapter(settings),
        RazorpayAdapter(settings),
        ShopifyAdapter(settings),
        NotionAdapter(settings),
        GitHubAdapter(settings),
        LinearAdapter(settings),
        CustomMCPAdapter(settings),
        TelephonyAdapter(settings),
    ]


def collect_integration_health(settings: Settings) -> list[AdapterHealth]:
    return [adapter.health_check() for adapter in build_adapters(settings)]
