# G15.3 / G15.4 — engineering verification (2026-12-16)

Version: 0.15.0-rc.2. Base: G15 Windows hotfix commit `426367e`. Owner reported all eight Windows pilot UI steps PASS in the conversation. The following additional engineering checks were performed here using synthetic data, Node 22.24 and locally provisioned PostgreSQL 16 (native server, not Docker).

| Check | Actual result |
|---|---|
| Full offline regression + new staging tests | 426/426 PASS |
| API TypeScript build and typecheck | PASS |
| Existing HTTP/PostgreSQL suites | 15/15 PASS |
| Fresh migrations and repeat deploy | 16 applied; repeat no pending migrations; no migration changed |
| Global Stop via existing real Super-admin HTTP and scoped DB roles | PASS: two workspaces, Operator denied, active shared transaction conflict, stop after claim, pause persists across API restart, stale version denied, two committed audit events |
| Lease recovery and bounded load | PASS: expired claimed lease recovered using a new API/worker instance, 48 new jobs, six replays, concurrent batches of six, 50 total completed for test actor A, 50 notifications, actor B isolated |
| Database interruption | PASS on native PostgreSQL: readiness 200→503→200; liveness 200 |
| Restore quarantine SQL | PASS on migrated native PostgreSQL with synthetic fixture: old credentials revoked, worker and organization retention disabled, push SENDING→UNKNOWN and PENDING→SKIPPED, global pause, 250,000 VND unchanged and unscoped RLS read denied |
| Backup envelope | Existing round-trip, wrong key, mutation, malformed archive tests PASS; actual pg_dump/pg_restore not executed here |
| TLS with mock upstream | PASS: missing/untrusted client refused, wrong server CA refused, server cert as client refused, host/origin/forwarded headers rejected, disallowed paths/body size rejected, permitted request succeeds |
| TLS with actual API and DB | PASS: authorized customer request, real synthetic login, cross-workspace denied, logout/revocation, disabled GMF and outbound |
| Native Node private staging launcher and second-terminal probe | PASS (normal shutdown using script-owned hook) |
| Rate and concurrent request budget | PASS unit tests; not public capacity benchmark |

One observed synthetic load run: enqueue p95 204 ms, drain 2,702 ms, total enqueue/retry/drain 3,899 ms. These are measurements on the temporary execution environment, not SLA/VPS estimates. Lease expiry was simulated by adjusting the dedicated synthetic test row's lease time; database stop/restart exercised a real local server.

## Remaining acceptance

Docker/PowerShell and actual custom-format encrypted archive restoration need the owner-operated Windows rehearsal or the configured Linux CI job. Docker, pg_dump/pg_restore, and PowerShell are unavailable in this execution environment; the restore-quarantine test is **not** proof of archive recovery. Remote CI and fresh dependency audit were not run; locked dependency versions are unchanged from G15. No independent penetration test, real provider calls, public TLS deployment, real-device testing or production release approval. The private staging TLS certificates are ephemeral and never included in the source archive.

Do not move to G15.5 live inbound until the recovery rehearsal is PASS, official rights are available, and the network/security review approves the provider ingress and supported event contract.

## Windows migration launcher hotfix
Owner log: 426/426 offline tests, Prisma generation/typecheck/build, and disposable Docker DB startup succeeded. Rehearsal stopped because the migration wrapper started Prisma from repository root, where no Prisma schema exists. The wrapper now launches Prisma with an explicit API-root working directory without changing credentials, schemas or migrations. Verified on native synthetic PostgreSQL using `node apps/api/scripts/migrate.cjs` from repository root twice (16 applied, second run no pending migrations); restore quarantine SQL also passed. Added an offline regression using a fake Prisma CLI from three working directories and the wrong-role rejection: 427/427 tests PASS. Windows Docker backup/restore still awaits owner rehearsal.
