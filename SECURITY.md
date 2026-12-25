# NEXORA — Security Baseline

## Enforced in Phase 1
1. **Server-side tenant isolation:** Every protected endpoint resolves `workspace_id` from the signed JWT and verifies active membership in `workspace_members`. Requests cannot pass a `tenant_id`/`workspace_id` to read or mutate another workspace's records.
2. **Cross-tenant test coverage:** Automated tests verify that Workspace B cannot read, list, update, or approve Workspace A's products, leads, customers, tickets, approvals, or ledger entries.
3. **Password hashing:** Salted `bcrypt` hashes via `bcrypt` library (never plaintext or reversible encryption).
4. **Session tokens:** Signed HS256 JWTs (`PyJWT`) with expiration and `HttpOnly`, `SameSite=Lax` cookies (`Secure` when `APP_ENV=production`).
5. **Secret hygiene:** `.env` is excluded via `.gitignore`. All provider secrets stay strictly server-side. `NEXT_PUBLIC_*` only holds the public API base URL.
6. **Request tracing & error hygiene:** Every response includes `X-Request-ID`; unexpected exceptions return safe JSON payloads without stack traces or secrets.
7. **Honest action controls:** Tier 3 approvals record reviewer identity, timestamp, and resolution note; no fake execution is claimed on approval in Phase 1.
8. **Role checks:** Mutating workspace governance actions (e.g., approving/rejecting Tier 3 items) enforce `owner`/`admin` role.

## Required Before Production
- Enforce strong `JWT_SECRET` (≥32 random bytes from deployment secret manager).
- Enable PostgreSQL Row-Level Security (RLS) alongside repository-level filters as defense-in-depth.
- Encrypt stored third-party OAuth tokens at rest (KMS / envelope encryption).
- Add rate limiting, timeouts, exponential backoff, and circuit breakers on external provider calls.
- Implement prompt-injection delimiters, untrusted-data framing, and tool argument allowlists in Phase 3.
- File upload MIME/size validation, malware scanning, private S3 buckets, and short-lived signed URLs.
- Calling/messaging consent, opt-out, quiet hours, and local regulatory checks before live telephony/WhatsApp.
- User data export and deletion workflows.
