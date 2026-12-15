# G14C.1 — Customer Web & PWA foundation (local RC)

Browser customer portal with the same NestJS API and authorization as Android/iOS. Additive only; no migration, package, native or Admin file replacement. Node 22.13+ (existing project requirement). Static HTML/CSS/JS, no new dependencies. Local server binds 127.0.0.1 and proxies an explicit allowlist to a fixed loopback API port. **Do not publish this pilot server to the Internet or change its bind/Host checks.** Production and HTTPS require separate G15 work, including rate limiting (backend currently sees a shared proxy IP), security review, trusted reverse proxy, browser/mobile testing. Existing backend config only accepts test/development.

## Install
Extract ZIP to project root after G14B.2 Core. It contains `scripts/install-g14c.mjs`, `scripts/install-g14c.test.mjs`, `updates/g14c/manifest.json` and payload. Run:

```
node --test scripts/install-g14c.test.mjs
node scripts/install-g14c.mjs
node scripts/install-g14c.mjs --apply
node --test tests/g14c-web.test.mjs
```

No existing application files are overwritten. Installer requires known G14B.2 API and admin anchors. If G14B.2 runtime tests have not passed, run them separately; G14C does not certify G14B.2.

## Launch real synthetic backend + Web
Docker Desktop running; use audited `apps/api/package-lock.json`. In a child PowerShell:

```
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14c.ps1 -LaunchDemo
```

The script builds existing API, creates separate `tutor-g14c-test-<random>` Docker project on DB port 55474, applies the existing 16 migrations, runs a real login / scoped reads / idempotent student creation / cross-tenant denial / logout smoke test through the Web proxy. It then displays URL (default `http://127.0.0.1:3083`) and disposable demo email/password. Use demo accounts only. No real provider actions. Ctrl+C ends demo. If cleanup fails or is interrupted, inspect the specifically printed test project; never delete other volumes. Without `-LaunchDemo`, script runs tests and exits. `-SkipDatabase` runs Node-only checks. Real integration and PowerShell are not executed in packaging environment.

For an already-running **local development** API on 127.0.0.1:3000, use `node apps/customer-web/server.mjs` and log in with an already-verified account for that API. Change `G14C_API_PORT` only if needed. Same database = shared data with app. No database credentials needed by Web server. Do not use actual sensitive data in demo. Registration, password recovery and email verification still use existing app/development process; no web signup yet.

## Included features and limits
- Existing login, memory-only access/refresh tokens, serialized requests, refresh on use, logout, workspace switch, pagination in lists. Reload or page close discards tokens; closing tab is NOT guaranteed server logout, use logout button. In an ambiguous refresh failure, log in again. Mutations never auto-retry; for student/class/busy/billing the in-memory idempotency key is retained while retrying the same form after failure (navigation/reload may lose it; inspect list before trying again). Creating organization is not idempotent. No offline data cache, service worker, external analytics, or third-party script.
- Personal: dashboard, list/create/rename students, list/create class, next 7 days calendar, add/list busy blocks, monthly fee forecast and invoice list, bot config and worker toggle, manually simulate messages, read history/inbox/application list, view plans and create simulated order. Creating class requires completing recurring schedule in existing app. Does not send Zalo messages, does not turn on a real worker process, does not confirm payment. No real money.
- Organization: switch workspace, dashboard, recruitment details and applicant list (per backend role), owner member list, owner billing. No web review/assignment/membership edits or CV workflow yet.
- Responsive styling, dark mode via device, manifest and app icons, iOS standalone metadata. **Not an installed/verified PWA yet**: HTTPS, Safari Add to Home Screen, device E2E, offline policy and notifications are pending. Loopback URL is PC only. No opening to LAN/VPS in this release.
- Browser smoke attempt in packaging environment failed before navigation (managed Chromium URL policy blocked localhost). User browser test checklist: login, select workspace, create student/class/busy, read calendar and finance, set Bot config and stop, create simulated order only if a price exists, check org and logout. Resize viewport to 390px. Verify in App against same dev API. Verify expired session and forbidden workspace, no data in localStorage/sessionStorage. Do not use real personal data. `tests/g14c-browser-fixture.mjs` optionally launches purely fake local UI dataset for visual checks; no DB, never for production.

## Next
G14C.2 full tutor workflows (recurring schedules, attendance, makeups, finance writes, application handling, export/import), G14C.3 org management and role tests, G14C.4 actual device/HTTPS/PWA checks; G15 isolated VPS. Existing G13/G14 missing production items stay open.
