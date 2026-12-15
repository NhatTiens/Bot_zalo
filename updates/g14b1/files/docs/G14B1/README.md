# G14B.1 – Billing sandbox core RC

Requires installed G14A and its passing local suite. This is a **synthetic payment-order sandbox**; no real payment, payment provider, invoice, coupon, real checkout, mobile store or automatic billing. No price seeded. Never transfer money based on the screen. G14A legacy preview behavior remains until explicitly settled in an isolated test workspace. The app grants no settlement permission to a customer or Admin Web.

## Install (Windows)
Stop API, workers, Admin and Flutter. Extract the update to the project root, then:

```powershell
node --test scripts/install-g14b1.test.mjs
node scripts/install-g14b1.mjs
node scripts/install-g14b1.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14b1.ps1 -BuildAndroid
```

Installer checks baseline and payload SHA256, backs up changed source outside project, refuses conflicting local edits. Does not touch the API lockfile, Flutter dependencies or native shells. Database port 55470 is separate and random Docker project is used by existing test-g103.ps1. No existing database migration is performed. `-SkipBackend` only for subsequent isolated Flutter check, not initial acceptance. Expected 170 root regression + 88 extended/logic/admin, 7 installer, 14 top-level backend HTTP/PostgreSQL, 30 Flutter tests. Actual runtime not executed in packaging environment. Audit with existing `scripts/audit-g10.ps1`.

## API
All routes use bearer authentication, X-Workspace-Id, existing identity scope and workspace lock. Only owner for organization; personal owner verified by IdentityService. `GET /api/v1/billing/personal` or `/organization` returns simulationOnly=true, checkoutEnabled=false, prices, subscription, latest 100 orders. POST to matching `/orders` with exactly:

```json
{"requestId":"12345678-1234-4234-8234-123456789abc","plan":"TUTOR_PRO","days":30,"priceVersion":1,"amountVnd":125000}
```

Example amount is synthetic, not a proposed commercial price. Exact quote replay returns same order; changing quote under same UUID gives 409. Price changes require new quote. Orders are PENDING, EXPIRED (30 minutes, UTC), SIMULATED. No public settlement route. 3 open orders and 500 total orders per workspace in pilot. Old pending orders expire normally; stale entitlement version prevents settlement. List capped at 100; no pagination or deletion workflow yet.

## Offline synthetic price and settlement CLI
Use only on an isolated disposable local tutor_test/tutor_dev database already migrated with all 16 migrations, not real user data. The `MIGRATION_DATABASE_URL` must be the local migrator URL (same format as G14A); keep secrets local. The test script destroys its successful disposable database; use a separately started synthetic dev database for manual demo, following G11/G14A dev instructions. Do not reuse a production DB, port or Docker volume. No permanent pricing set by the installer.

```powershell
node scripts/billing-pilot.mjs prices
node scripts/billing-pilot.mjs price TUTOR_PRO 30 125000 0 true --confirm-synthetic
node scripts/billing-pilot.mjs price TUTOR_PRO 365 1000000 0 true --confirm-synthetic
```

`0` means create; existing price updates require exact current version. `false` disables a price for new orders; existing quotes retain their captured amount until expiration. Price periods are fixed 30/365 days, NOT calendar months/years. Open the app's Account tab > Gói dịch vụ và đơn thử nghiệm, create an order and copy UUID. To inspect or settle (use actual synthetic UUIDs):

```powershell
node scripts/billing-pilot.mjs orders <workspace-uuid>
$event = [guid]::NewGuid().ToString()
node scripts/billing-pilot.mjs settle <workspace-uuid> <order-request-uuid> $event 125000 --confirm-synthetic
```

If ambiguous outcome, reuse exact event and same amount; do not generate a new event. The function validates role/session_user, local synthetic database name, active verified owner, matching plan and amount, expiry and base entitlement version, then writes one entitlement event and updates order in same transaction. Reusing the same settlement UUID for the same order is idempotent; different UUID on settled order rejected. Same-plan renewal adds 30/365 days to remaining time; cannot exceed existing G14A 366-day horizon. Active cross-plan change denied (no proration); after expiry can choose compatible plan. Orders use immutable captured quote. G14A `MANUAL_GRANT` reason is used; billing order explicitly links event UUID and SIMULATED state, not proof of a payment. No automatic renewal. Existing free management is not changed.

## Permissions and limitations
Operational schema `ops_billing` (outside Prisma models) has two tables, RLS on orders scoped to current user and workspace. Runtime can read prices and scoped orders, insert only quote fields; cannot update/delete or execute settlement. SQL checks owner, quote, and version. Migrator is privileged and only for local disposable operations, not a production admin credential. No new dependency, no new secrets, no external calls. Billing data is not part of G7 exports; deletion, retention, invoice/tax, reconciliation, price history and dashboard/quotas require later work. FK restricts deletion until retention process is designed. Native App Store/Google Play rules, payment provider contracts, webhook and accounting must be addressed before selling digital subscriptions. No claim of payment security certification. Mobile request ID is retained during the screen session, not persisted across app termination; reopen and inspect recent orders before retrying. No real-device E2E. Existing Zalo/Firebase/iPhone and G13 operational gates remain open.
