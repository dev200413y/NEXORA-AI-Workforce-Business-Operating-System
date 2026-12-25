# NEXORA — Database Schema

Migrations are managed by Alembic (`backend/alembic`). Production target is **PostgreSQL 16 + pgvector** (`docker-compose.yml`). When PostgreSQL is unavailable locally, the schema migrates identically on **SQLite** (pgvector extension step is dialect-guarded for PostgreSQL only).

## Phase 1 Implemented Tables

### Identity & Tenancy
- `organizations` (`id`, `name`, `slug`, `plan_tier`, `created_at`)
- `users` (`id`, `email`, `full_name`, `password_hash`, `is_active`, `is_demo`, `created_at`)
- `workspaces` (`id`, `organization_id`, `name`, `slug`, `workspace_type` [`personal` | `creator` | `business` | `agency` | `enterprise`], `is_demo`, `created_at`)
- `workspace_members` (`id`, `workspace_id`, `user_id`, `role` [`owner` | `admin` | `member` | `viewer`], `created_at`, unique `(workspace_id, user_id)`)

### Business Context & Operations (Tenant-Scoped via `workspace_id`)
- `customers` (`id`, `workspace_id`, `name`, `email`, `phone`, `company`, `notes`, `is_demo`, `created_at`, `updated_at`)
- `leads` (`id`, `workspace_id`, `customer_id`, `title`, `source`, `status`, `value_inr`, `owner_user_id`, `notes`, `is_demo`, `created_at`, `updated_at`)
- `products` (`id`, `workspace_id`, `sku`, `name`, `category`, `unit_price_inr`, `stock_qty`, `reorder_level`, `unit`, `supplier_name`, `is_demo`, `created_at`, `updated_at`, unique `(workspace_id, sku)`)
- `support_tickets` (`id`, `workspace_id`, `customer_id`, `subject`, `description`, `status`, `priority`, `channel`, `is_demo`, `created_at`, `updated_at`)
- `activities` (`id`, `workspace_id`, `customer_id`, `lead_id`, `ticket_id`, `activity_type`, `summary`, `status`, `source_agent`, `created_by_user_id`, `created_at`)

### AI Workforce, Governance & Integrations
- `approvals` (`id`, `workspace_id`, `action_type`, `permission_tier`, `title`, `summary`, `payload_json`, `status` [`awaiting_approval` | `approved` | `rejected` | `executed` | `failed`], `requested_by_agent`, `reviewed_by_user_id`, `reviewed_at`, `resolution_note`, `created_at`)
- `integrations` (`id`, `workspace_id`, `provider`, `display_name`, `category`, `status` [`live` | `demo` | `disconnected` | `expired` | `not_configured` | `error`], `scopes_json`, `last_health_check_at`, `last_error`, `config_meta_json`, `updated_at`, unique `(workspace_id, provider)`)
- `agent_work_ledger` (`id`, `workspace_id`, `run_id`, `agent_name`, `action`, `permission_tier`, `status` [`draft` | `awaiting_approval` | `verified` | `failed` | `partially_completed`], `input_summary`, `result_summary`, `result_payload_json`, `verification_ref`, `created_at`)
- `audit_logs` (`id`, `workspace_id`, `actor_user_id`, `event_type`, `entity_type`, `entity_id`, `request_id`, `metadata_json`, `created_at`)

## Planned Tables (Phases 2–5)
- `conversations`, `messages`, `agent_runs`, `tasks`, `automations`, `automation_runs`
- `integration_accounts`, `encrypted_credentials`, `webhook_events`, `sync_runs`
- `contacts`, `communication_threads`, `communication_messages`, `calls`, `call_transcripts`
- `deals`, `ticket_events`, `suppliers`, `inventory_movements`, `purchase_orders`
- `invoices`, `invoice_items`, `expenses`, `payments`, `reconciliation_records`
- `brands`, `brand_guidelines`, `campaigns`, `content_items`, `content_assets`, `scheduled_posts`, `metrics`
- `documents`, `document_chunks` (pgvector embedding column), `knowledge_sources`, `file_assets`, `policy_rules`, `notifications`
