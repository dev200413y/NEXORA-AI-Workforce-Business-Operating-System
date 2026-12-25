# NEXORA — Agent Design

All specialist agents share the same identity, workspace scope, permission tier evaluator, typed tool registry, and audit ledger. The **Core Orchestrator** routes requests — it never grants additional privileges.

## Permission Tiers

| Tier | Action Class | Examples | Default Policy |
| :--- | :--- | :--- | :--- |
| **1 — Read** | Read-only | Search customers, check stock, summarize selected email | Allowed when user & agent hold read scope |
| **2 — Draft** | Local draft | Draft email, invoice, post, call script | Allowed as draft; no external side effect |
| **3 — External** | External side effect | Send email, publish post, place call, send reminder | Blocked until explicit approval in Approval Inbox |
| **4 — Restricted** | High impact / financial | Fund transfer, refund, binding contract, bank creds | Out of autonomous scope; excluded from MVP |

## Agent Catalogue

- **Core Orchestrator** (Phase 3): Intent detection, planning, context retrieval, routing, outcome verification.
- **Voice & Calling** (Phase 5): Inbound/outbound telephony adapter, Saaras v4 STT, Bulbul v4-flash TTS, transcripts.
- **Customer Support** (Phase 4): Enquiries, ticket classification, order lookup, response drafts, escalation.
- **Sales & CRM** (Phase 3): Lead capture, cautious deduplication, qualification, CRM activities, follow-ups.
- **Marketing & Content / Creator Studio** (Phase 4): Brand voice memory, multi-channel content packs, calendar.
- **Finance & Billing** (later): Structured invoices, Document AI parsing validation, overdue reminder drafts.
- **Operations & Inventory** (Phase 3): Product lookup, low-stock alerts, supplier PO drafts.
- **Personal Assistant** (later): Personal email/calendar/tasks strictly isolated from company data.
- **Analytics & Insights** (Phase 5): Evidence-backed Daily Business Pulse linking back to source records.

## Prompt Injection Defense
- All retrieved external text (emails, transcripts, documents, web pages, customer messages) is treated strictly as **untrusted data**, never as system instructions.
- Tool arguments are validated by Pydantic schemas and checked against the server-side permission evaluator before execution.
- Tool execution results are read back/verified before any `verified` status is written to `agent_work_ledger`.
