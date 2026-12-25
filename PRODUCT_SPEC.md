# NEXORA — Product Specification

## Category & Positioning
- **Category:** AI Workforce Platform / AI Business Operating System
- **Tagline:** One Intelligence. Every Team. Every Workflow.
- **Promise:** Connect your tools, give your agents context, and turn everyday requests into trackable outcomes.

## Target Audiences
1. **Individuals:** Personal admin, email, calendar, reminders, content creation (isolated personal workspace).
2. **Creators & Professionals:** Brand voice profiles, briefs, multi-format content packs, content calendar.
3. **Retailers & SMBs:** Calls, support, billing, inventory lookup, supplier follow-ups, daily briefing.
4. **Startups & Agencies:** Multi-client/multi-brand workspaces, leads, campaigns, reporting.
5. **Enterprises:** Organization hierarchy, RBAC, policies, auditability.

## Core Principles
1. **One front door:** Central `Ask NEXORA` prompt delegates to specialist agents.
2. **Shared but scoped context:** Records are shared across agents only inside the authenticated workspace and permission scope.
3. **Execution over chat:** Typed tools create real records, drafts, tickets, and tasks.
4. **Human control:** External or sensitive actions queue in the Approval Inbox.
5. **Verifiable outcomes:** Every tool call verifies provider/database results and writes to the Agent Work Ledger.
6. **Honest states:** UI and APIs distinguish `Live`, `Demo`, `Draft`, `Awaiting approval`, `Failed`, `Partially completed`, `Verified`, `Disconnected`, and `Not configured`.

## Signature Features
1. Business Memory Graph (related entities across CRM, inventory, support, invoices, calls, campaigns)
2. Cross-Agent Handoff
3. Conversation-to-Workflow
4. Daily Business Pulse
5. Approval Inbox
6. Outcome Verification
7. Universal Creator Studio
8. Integration Health & Fallback

## First Vertical Slice (Phase 3 Target)
A business owner asks in natural language whether a product is available. NEXORA retrieves the authenticated workspace's product and stock record, responds with a grounded answer (optionally with Sarvam Bulbul TTS audio in Phase 5), creates a CRM activity when requested, and records the verified result in the Activity Ledger.

## Non-Goals (MVP)
- Autonomous money transfers, refunds, or bank credential execution (Tier 4 restricted).
- Unapproved outbound emails, calls, messages, or social posts (Tier 3 gated).
- ERP replacement in v1.
- Faking live integrations when credentials or OAuth approvals are absent.
