# G13B.2 – Global Worker Gate & Operations RC

## Scope and installation

Baseline: G13B.1 installed and validated; G12.1B HTTP Hotfix 1 installed. Stop Admin Demo, Backend and both Worker processes before patching. Extract the update into the existing project root. Run:

```powershell
node --test scripts/install-g13b2.test.mjs
node scripts/install-g13b2.mjs
node scripts/install-g13b2.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13b2.ps1
```

The full test launches separate synthetic databases on ports 55464 and 55466 with unique Docker project names. It runs the Backend build, Prisma deployment, all 12 existing top-level HTTP/PostgreSQL tests (expanded for the gate), prior logic tests, and two Admin PostgreSQL tests. No real database migration is made by the installer or tests. Retain any failed synthetic volume until diagnosis. `-SkipBackend` is only for a subsequent Admin-only check after full Backend PASS. No Flutter or native configuration changes. No dependency upgrades. The 36 Prisma tenant models remain; a separate operational schema and its singleton are added by migration 14. SQL provisioning for Admin is separate from Prisma, as in G13A/B.1.

After full PASS, open the synthetic Admin demo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13b2.ps1 -SkipBackend -LaunchDemo
```

Access http://127.0.0.1:3081. Log in as `super` with the disposable token printed locally. Do not share it. The initial gate is open; it does not enable any disabled Worker or live provider. Refresh the global gate, select a reason, confirm and re-enter the token. Verify the new version and audit record. Log in as operator/support to check read-only gate access; only Super can change it. On 409, read current status/history and retry with a fresh version after active local transactions finish. Do not automatically retry ambiguous writes. Ctrl+C ends the demo.

## Gate semantics

`ops_worker_gate.allowed()` obtains a shared transaction-scoped advisory lock using the reserved pair (1302026,1). Backend uses it inside existing interactive transactions (PostgreSQL READ COMMITTED). Admin uses an exclusive try-lock, version check and unique request ID in one transaction with the audit insert. Conflicts return 409; no claim that a rejected stop succeeded. The runtime role can read only the singleton, not change it. Admin logins can only invoke fixed functions; the Super role alone may change the gate. Audit is append-only to application roles, not tamper-proof against database administrators. No direct grants to login roles. Missing schema/state or DB failure does not grant permission.

Paused: no new Tutor Worker enqueue (except an existing duplicate lookup), claim, processing, push claim, or Worker/Bot enable. An already claimed Tutor job returns to PENDING on processing if its lease is still valid. Org automatic processing/retention and manual queue processing are blocked. Owner cannot enable org policies. Manual recruitment, finance, draft creation/copy, and explicit manual retention remain available. Existing jobs can expire and housekeeping/heartbeat can continue. The local policy is preserved, and opening the gate allows previously enabled policies to resume. An advisory lock is not a network cancellation mechanism: FCM pre-send recheck reduces the window, but a claim already about to send or an in-flight network call cannot be guaranteed cancelled. This gate is NOT a replacement for stopping the actual processes or disabling provider credentials in an emergency. No direct Zalo sends added.

Admin endpoints: `GET /api/global-gate` all three roles, `GET /api/global-gate/history` SUPER/OPERATOR, `POST /api/global-gate` SUPER only. POST exact keys: `requestId` UUID, `paused` boolean, `version` positive integer, `reason` fixed code, `token` 64hex, `confirm:true`. Reauth, same-origin, rate limit, unique ID, version check. No token passed to SQL.

## Deployment boundary

Admin remains loopback-only, local development/test. Before eventual rollout, back up and rehearse restoration; stop every old Backend and Worker instance; apply new migration with existing migration role and apply `infrastructure/admin-g13b2/provision.sql` once AFTER G13A/B.1 provisioning. Do not rerun old provision scripts on an already provisioned DB. Restart only updated binaries; old binaries ignore the gate. Verify least privilege and live readiness. No production provisioning is performed by the update. Keep provider flags off during synthetic tests. Global gate state is not a production fleet supervisor; if mixed versions or a separate legacy bot are running, the gate cannot control them.

## Operations and backup evidence

Dashboard snapshot adds warnings for API/DB unavailable, local CPU >=90%, RAM >=85%, disk >=90%, pending expired jobs, unknown metrics. Thresholds are provisional defaults, not a SLA, and snapshots are not continuous alert delivery.

Local operator can verify up to 100 existing G7 encrypted `.zatbak` archives (one directory, no subdirectories), with the existing BACKUP_KEY already set securely in their local environment:

```powershell
node scripts/ops-backup-inventory.mjs D:\Backups
```

No key is generated or printed; no archive or database is written. Report lists archive name, authenticated source/timestamp, encrypted byte count and SHA256, and `restoreVerified:false`. Invalid archive or wrong key is UNVERIFIED and yields nonzero exit; an empty directory also yields nonzero. Use a trusted local directory with no concurrent writes. Authenticity is NOT proof of recoverability. Never send the key, dump or real customer data into chat. Use existing G7 dedicated synthetic recovery procedure after validating target roles/schema and stopping services; do not invoke a restore from Admin Web. New ops schemas/role grants need a separate restore rehearsal before production. Preserve the audit and gate during any recovery; re-verify paused state before starting Workers. The G7 backup tool is unchanged, and no live backup/restore was performed.

## Deferred items

Support ticket workflow, Admin lifecycle UI, MFA, independent audit retention, automatic alert delivery, verified production backup/restore, and fleet supervisor remain open. The current local token auth is not production MFA. Keep Admin inaccessible to the public Internet. No new external services or credentials.

## Evidence

Node regression and mock HTTP tests, installer tests, syntax transpilation only in packaging environment. PostgreSQL/Docker, Prisma full semantic build and PowerShell are not run here. Use the commands above to validate. Flutter unchanged; no APK needed. Do not treat static tests as production deployment verification.
