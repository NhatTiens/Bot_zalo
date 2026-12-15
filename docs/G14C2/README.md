# G14C.2 – Full Teaching Web Integration (core RC)
Requires G14C.1 installed, optionally Glass Theme. Stop customer web before update. No API code, migrations, Flutter or audited dependencies changed. Existing API is the authority; no local salary calculation or duplicate data store. 11 main personal menu items (students inside classes; busy inside calendar). Navy background and 220ms navigation. Browser tokens remain in memory. Loopback-only.

## Install
From repository root, extract ZIP, run `node --test scripts/install-g14c2.test.mjs`, `node scripts/install-g14c2.mjs`, `node scripts/install-g14c2.mjs --apply`. Backup path printed. Do not apply older G14C.1/Glass installer again after upgrading. Installer refuses unrecognized edits; no force flag.

## Test
Docker Desktop, PowerShell `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14c2.ps1 -LaunchDemo`. Synthetic isolated port 55476, web 3083. Uses existing audited API package-lock.json, npm ci, 16 migrations. Ctrl+C stops demo; on failed tests isolated volume retained. Never connect this script to live DB. Without Docker: `node --test tests/g14c-web.test.mjs tests/g14c2-web.test.mjs`. For existing development API already running locally: `node apps/customer-web/server.mjs` (default API 3000). Do not expose to Internet. No APK rebuild.

## Scope
- Student create/rename; classes create, search, rename, pricing revision, recurring schedule revisions, pause/resume/end, view history. Effective dates must follow latest revision and be in the allowed future range. No destructive deletion.
- Calendar month grid, day detail, attendance, free/charged absence, future planned restoration when backend permits, makeup from original free absence (one per absence, future planned cancellation then recreate), busy create/update/archive future. Backend checks conflicts and 90-day horizon. No matching rule changes; makeup excluded by default.
- Finance month navigation, projection vs elapsed vs confirmed vs actual net cash vs issued invoice due; six-month report, per-class preview, issue invoice, receipts, credit allocation, refund (unallocated or allocated), ledger, reminder draft. No automatic collection/send. ADVANCE_MONTH is a monthly flat fee, not V6's projected session sum. Historical report shows current balances, not historical as-of balance. Package management, full reconciliation/adjustments/close, application fee flow and full organization writes still on existing App or later web phases. Backend may reject changes after invoicing/closed periods; do not bypass.
- JSON export excludes contact values, requires reauthentication. Starter/1 import only empty workspace, exact preview digest + reauth; no direct V6 backup restore, history or money import. A V6 migration converter requires explicit validation of historical data and separate staged migration, not silently importing cash. No real backup restore.
- Web integration uses existing endpoints and strict allowlist; no payment settlement, admin, Zalo personal session or real send. Not production ready.

## Verify
Local Node suite and mock HTTP tests are separate from real NestJS/PostgreSQL and browser/device acceptance. Test data only. Check account scope and app/web refresh against same development backend. Safari/PWA, live providers, actual VPS remain separate.
