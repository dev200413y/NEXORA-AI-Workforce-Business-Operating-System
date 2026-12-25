# NEXORA — Integrations & Sarvam Usage

## Verified Sarvam AI Capabilities (`docs.sarvam.ai`)

All Sarvam requests run **strictly on the backend** with `api-subscription-key` (or `Authorization: Bearer` for V2 Chat Completions). Keys are never exposed to the browser or committed to Git.

| Capability | Verified Endpoint | Verified Model ID(s) | Key Constraints & Notes |
| :--- | :--- | :--- | :--- |
| **Chat Completions V2** | `POST https://api.sarvam.ai/v2/chat/completions` (`GET /v2/models` for live catalog) | `sarvam-105b` (default), `sarvam-105b-conversations`, `glm5.3`, `glm5.3-flash`, `gemma4` | OpenAI-compatible `tools` / `tool_choice`; legacy `functions`/`function_call` rejected. |
| **Saaras STT** | `POST https://api.sarvam.ai/speech-to-text` (REST), `GET /speech-to-text-realtime/ws`, `POST /speech-to-text/job/v1` (Batch) | `saaras:v4` (default), `saaras:v3` (legacy) | REST ≤ 30s; Batch ≤ 2 hrs; WAV/MP3/AAC/FLAC/OGG/Opus/M4A/WebM; 22 Indian languages + English. |
| **Bulbul TTS** | `POST https://api.sarvam.ai/text-to-speech` (REST), `/text-to-speech/stream`, `wss://api.sarvam.ai/text-to-speech/ws` | `bulbul:v4-flash` (latest), `bulbul:v3` (legacy) | REST/WS max 2,500 chars; HTTP stream max 3,500 chars; 11 Indian languages + code-mixing. |
| **Document AI** | `POST /doc-ai/v1/job/{parse\|extract\|split\|classify}` + `/status`, `/results`, `/download-url` | `sarvam-vision-v1` | Asynchronous submit → poll → fetch lifecycle; OCR output must be validated before accounting use. |

> **Important:** Sarvam provides AI capabilities only. It does **not** provide Gmail, Google Calendar, CRM, telephony, WhatsApp, social publishing, or payment integrations. Those require separate provider credentials, OAuth scopes, and approval checks.

## Standard Connector Contract

Every connector in `backend/app/adapters/base.py` implements:
- `connect()`
- `disconnect()`
- `health_check()`
- `list_capabilities()`
- `execute(action, payload)`
- `verify(action_id)`
- `refresh_credentials()` (optional)

And exposes: `provider`, `display_name`, `category`, `status`, `scopes`, `rate_limits`, `supported_actions`, and normalized errors.

## Current Integration Priority & Status

| Priority | Integration | Phase | Current State (without creds) |
| :--- | :--- | :--- | :--- |
| **P0** | Sarvam LLM (Chat V2) | Phase 3 | `not_configured` (adapter interface + mock ready) |
| **P0** | Internal DB Tools (CRM/Inventory) | Phase 1–3 | `live` (workspace-scoped PostgreSQL/SQLite repos) |
| **P1** | Sarvam Saaras v4 / Bulbul v4-flash | Phase 5 | `not_configured` |
| **P1** | Google Gmail / Calendar | Phase 4 | `disconnected` (OAuth creds missing) |
| **P1** | Telephony Adapter | Phase 5 | `not_configured` (simulator planned until compliance/creds) |
| **P2** | WhatsApp Business Cloud API | Later | `not_configured` |
| **P2** | Social Platforms | Later | `not_configured` (export-ready drafts fallback) |
| **P3** | Accounting / ERP | Later | Planned connector |
