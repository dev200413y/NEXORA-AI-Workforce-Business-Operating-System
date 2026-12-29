"""Application configuration loaded strictly from environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BASE_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BASE_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # App
    app_name: str = "NEXORA API"
    app_version: str = "0.1.0"
    app_env: str = "development"
    app_url: str = "http://localhost:3000"
    api_base_url: str = "http://localhost:8000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    enable_demo_login: bool = True

    # Database & jobs
    database_url: str = "sqlite:///./data/nexora.db"
    redis_url: str = "redis://localhost:6379/0"

    # Authentication (JWT & Firebase public project ID)
    jwt_secret: str = Field(default="dev-only-insecure-secret-change-in-production-min-32b")
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 720
    session_cookie_name: str = "nexora_session"
    firebase_project_id: str = "nexora-2f365"

    # Sarvam AI (backend only — never expose to frontend)
    sarvam_api_key: str = ""
    sarvam_api_base_url: str = "https://api.sarvam.ai"
    sarvam_chat_model: str = "sarvam-105b"
    sarvam_stt_model: str = "saaras:v4"
    sarvam_tts_model: str = "bulbul:v4-flash"
    sarvam_doc_model: str = "sarvam-vision-v1"

    # Optional third-party integrations
    samvaad_webhook_secret: str = ""
    samvaad_api_key: str = ""  # Sarvam Voice Agents API key (env/ECS only — never hardcode)
    samvaad_org_id: str = "01a2a7af-f37b-74fe-8847-4404d893beff"
    samvaad_workspace_id: str = "01a2a7af-f382-7fb4-a3f2-1db746783461"
    samvaad_app_id: str = "Conversatio-6273743e-a0ef"
    samvaad_app_version: int = 1
    samvaad_connection_id: str = "3f39033f-e7-0998305d-4be0"
    samvaad_phone_number: str = "+917965865417"
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/v1/integrations/google/callback"
    telephony_provider: str = ""
    telephony_account_id: str = ""
    telephony_auth_token: str = ""
    telephony_number: str = ""
    whatsapp_access_token: str = ""
    whatsapp_phone_number_id: str = ""
    object_storage_endpoint: str = ""
    object_storage_bucket: str = ""
    object_storage_access_key: str = ""
    object_storage_secret_key: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"

    @property
    def database_dialect(self) -> str:
        url = self.database_url.lower()
        if url.startswith("postgresql") or url.startswith("postgres"):
            return "postgresql"
        if url.startswith("sqlite"):
            return "sqlite"
        return url.split(":", 1)[0]

    @property
    def is_sqlite_fallback(self) -> bool:
        return self.database_dialect == "sqlite"

    @property
    def sarvam_configured(self) -> bool:
        return bool(self.sarvam_api_key.strip())

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id.strip() and self.google_client_secret.strip())

    @property
    def samvaad_outbound_configured(self) -> bool:
        return bool(
            self.samvaad_api_key.strip()
            and self.samvaad_org_id.strip()
            and self.samvaad_workspace_id.strip()
            and self.samvaad_app_id.strip()
            and self.samvaad_connection_id.strip()
            and self.samvaad_phone_number.strip()
        )

    @property
    def telephony_configured(self) -> bool:
        return bool(
            self.telephony_provider.strip()
            and self.telephony_account_id.strip()
            and self.telephony_auth_token.strip()
        )

    @property
    def whatsapp_configured(self) -> bool:
        return bool(self.whatsapp_access_token.strip() and self.whatsapp_phone_number_id.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
