# G14A — Subscription entitlement pilot (RC)

No pricing, checkout, tax, coupon, payment processing, invoice issuance, renewal automation or mobile subscription screen in this release. No existing data is charged. No production deployment. Manual plan grants are NOT payment records. Four catalog codes: FREE (PERSONAL/ORG), TUTOR_PRO (PERSONAL), INTERMEDIARY and CENTER (ORG). The last two have the same implemented automation entitlement for now; future staff/usage limits are not implemented. All base personal and manual organization management remains free.

## Behavior
- Existing/new workspaces without ledger events remain in preview (FREE, enforcementEnabled=false); automation behaves as in G13B.2. Explicitly enroll a synthetic workspace with enforce=true to test restrictions. No global paid cutover.
- Only the latest event per workspace is effective; paid entitlement valid until expires_at exclusive. Duration 1–366 × 24h; FREE duration zero. Renewal is a manual replacement term starting now, not additive to unused term. Grant and revoke both append events; version zero means no event, stale version and repeated request UUID reject. No automatic payment or renewal. Preview can explicitly be restored with FREE/0/false.
- With enforcement on, enabling tutor bot/worker, new tutor queue ingress and claim/process/push are gated; manual simulation/draft/history, existing inbox and management remain. Organization reply queue submission, manual batch processing, enabling automated reply and trusted reply processing are gated. Existing READY drafts remain readable; manual replies and privacy retention remain free. Existing global pause, membership and allowlist checks remain. Already started network sends cannot be withdrawn; queue expiry and existing cleanup remain active.
- Migration 20261210140000_subscription_pilot adds one operational table outside the Prisma models. Runtime column-limited read, forced RLS, no runtime write. Offline migrator function only, uses workspace row lock shared with API transactions; the trusted DBA retains privileged access, not a tamper-proof audit system. No billing writes exposed in Admin Web. Do not use a migrator password in a browser, mobile app, runtime or exposed web service.

## Install and test
1. Stop running services. Extract update into existing G13B.2 project. `node --test scripts/install-g14a.test.mjs`; `node scripts/install-g14a.mjs`; `node scripts/install-g14a.mjs --apply`.
2. Start Docker Desktop. `powershell -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\test-g14a.ps1` (new synthetic DB on port 55468, checks current migrations and backend; uses verified API lockfile). Never migrates an existing database. `-SkipBackend` only logic tests, not acceptance. Admin PostgreSQL tests from prior G13B.2 are not repeated by this script; old installer tests are phase-specific, not intended for changed sources. No Flutter changes.
3. `powershell -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\audit-g10.ps1` to reconfirm current dependency audit. No dependency or native changes.

## Authenticated read API
GET `/api/v1/subscription/catalog`: four plan codes and metadata, no price or checkout.
GET `/api/v1/subscription/personal`: personal owner only; `X-Workspace-Id`.
GET `/api/v1/subscription/organization`: active organization member only; same header. Response shows assigned/effective plan, ACTIVE/EXPIRED/FREE, version, expiry UTC, enforcementEnabled and feature flags. Wrong scope returns 404, no token or other tenants' billing data.

## Offline synthetic pilot tool
Only on loopback `tutor_dev` or `tutor_test` with the migration already applied and local `MIGRATION_DATABASE_URL` supplied securely. Never paste credentials into chat. No automatic test database is kept after PASS; use an independently prepared synthetic dev database for interactive tests. Do not point the tool at existing customer data even if the name is tutor_dev. Use UUID of an actual synthetic workspace; do not copy placeholder UUIDs literally.

```
node scripts/subscription-pilot.mjs show <workspace-uuid>
node scripts/subscription-pilot.mjs set <workspace-uuid> <new-request-uuid> 0 TUTOR_PRO 30 true TRIAL --confirm-synthetic
```
For an organization use INTERMEDIARY or CENTER. For revoke, use latest version, new request UUID, FREE 0 true REVOKE. For explicit preview, use FREE 0 false PILOT. On conflict, inspect current state; never auto retry, never reuse a request ID. `show` only returns latest ledger event (not effective expiry); use API for effective rights.

## Remaining gates
Full PostgreSQL/Prisma build and HTTP tests, production-ready restricted billing operator and payment webhook, checkout UI, verified provider payments/refunds, app-store rules, actual invoice rules, pricing and usage caps, account lifecycle, Zalo and Firebase live, MFA/support/backup restore. No migration of user database until verified backup and rollout plan. Source reference does not include machine's audited lockfile. No new dependency added.
