# G12.1B — Intermediary Worker & Data Completion RC

Prerequisite: G12.1A installed and verified. Stop API/worker/Flutter first. Extract this ZIP into the existing project; do not replace the repository with a reference tree. No .env, dependency manifests, lockfile, native Gradle/iOS shells, or old migrations are touched. The installer checks normalized baseline hashes and exact payload hashes, writes a backup to sibling G121B-backups, and refuses divergent source. No existing database migration is performed by installing the files.

```powershell
cd D:\Projects\zalo-auto-tutor-platform
node --test scripts/install-g121b.test.mjs
node scripts/install-g121b.mjs
node scripts/install-g121b.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g121b.ps1 -BuildAndroid
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-g10.ps1
```

Docker Desktop needed for full suite. Synthetic databases use ports 55456 and 55458, fresh project names and volumes; no production DB touched. Do not use -SkipBackend on first acceptance. Target 215 logic/regression tests, 6 installer tests, 12 top-level HTTP/PostgreSQL tests (expanded organization fixture), 28 Flutter tests, analyzer zero, APK build, migration rehearsal PASS and audit zero. These are runtime acceptance targets, not results from the packaging machine.

## Reply jobs

Recruiter/Manager/Owner may enqueue a structured event with an explicit confirmed class code and UUID. No message body, sender ID, group history, or Zalo credential is accepted. Same event UUID in same org is idempotent, reuse for another recruitment conflicts. A maximum of 1000 job rows per workspace (pilot history cap; no automated pruning in this RC). The most recent 50 jobs for a recruitment are listed. Jobs expire after one hour. A batch of at most 20 is processed transactionally under the same organization lock; no network actions, no external side effects, no need for leases. READY only when the original recruitment version still matches, status FILLED and active assignment exists. Recheck before retrieving draft. Fees or other version changes conservatively invalidate drafts. Manager/Owner can process manually or cancel PENDING/READY. Draft text is generated only on retrieval; copying to clipboard does not send. A new user action receives a new UUID; Flutter retains event ID only while the screen exists if network result uncertain. No cross-restart durable client outbox yet.

## Automatic worker (separate optional pilot process)

Default off. In test/dev only, use an isolated database after full migration and build. Verify actual organization owner and workspace UUIDs locally. Start API separately. In a separate PowerShell in apps/api, set deployment allowlist (do not share secrets or paste them into chat):

```powershell
cd D:\Projects\zalo-auto-tutor-platform\apps\api
$env:ORG_WORKER_ENABLED='true'
$env:ORG_WORKER_OWNER_ID='YOUR_VERIFIED_OWNER_UUID'
$env:ORG_WORKER_WORKSPACE_ID='YOUR_ORG_WORKSPACE_UUID'
node --env-file-if-exists=.env dist/intermediary-worker-main.js
```

DATABASE_URL must refer to the same isolated database as API. The process never reads a personal workspace, does not take actor IDs from API requests, verifies active verified owner and owner membership every transaction, and takes the same user/workspace locks. Owner must enable individual flags in organization profile UI / 'Chính sách Worker tự động'. Manager/Recruiter cannot enable policy. Flags default false even for migrated profiles. Worker polls every 2s (5s when disabled), exponential backoff on errors, logs counts only; Ctrl+C stops it. No actual network sending, no auto assignment, no Zalo provider. Stop via policy to prevent subsequent transactions or stop process; already committed work cannot be undone. One fixed org per process, not a multi-org fleet or systemd deployment. Background process E2E remains separate from the synthetic test of trustedTick.

## CV TXT (optional local pilot)

Only Owner/Manager, only for consent-confirmed existing applicant and an open recruitment at save time. UTF-8 plain text max 8192 bytes (paste into mobile form); no arbitrary binary file or path, PDF/DOCX, native file-picker, OCR, image, or arbitrary filename. AES-256-GCM at rest, unique per-encryption IV, AAD binds org and applicant. Stored in separate table (not in list/report); GET metadata never returns text/ciphertext, POST explicit read returns plaintext to authorized actor only, with audit event and no-store API. Explicit consent removal deletes current TXT row without key; manual and retention redaction delete TXT too. TXT and structured summary consents are separate, clear both if both withdrawn. Cannot purge copies already seen by authorized people or database backups. Avoid unnecessary identifying information. Use synthetic data until privacy policies and backup retention are reviewed.

`ORG_CV_KEY` must be a stable, distinct 64-hex key in API process environment, never in source or update ZIP. Generate securely locally once, protect and back up key separately from DB. Example to generate only for a new isolated test environment (do not overwrite an existing key):

```powershell
$env:ORG_CV_KEY = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
```

Start API from same environment, or provision securely via your local protected .env. Missing key disables save/read, not clear. No key rotation tooling; losing key makes existing TXT unreadable. Do not expose key, log it, or use real CVs in a debug/non-HTTPS deployment.

## Retention

Manual preview: Owner gets count/hash of at most 25 eligible records, then confirms exact snapshot. If current candidate/version set changes, reject and preview again. Optional automatic policy: Owner explicitly enables retention, fixed allowlisted worker runs at most 25 records per 24h. Default disabled. Eligibility: REJECTED/WITHDRAWN/DECLINED, recorded terminal closure at least 90 days ago, no active assignment, not already redacted. G12.1B records terminal closure on state transition; existing legacy rows have NULL closed_at and are not automatically inferred or deleted. Manually resolve these via G12.1A redaction when authorized. Cancelled recruitments with still active applicants are not silently treated as closed. Redaction replaces alias/sourceRef/details/summary and deletes current TXT. Fee ledger, audit history, assignment and minimal applicant IDs stay. Not full legal erasure, no backup cleanup, no automatic legal retention guarantee; review policy before enabling. Automatic retention is irreversible in current data. It is independent of reply policy.

## Financial report

Owner/Manager selects YYYY-MM (2000-2099); counts receipts/refunds by ledger transaction time in UTC+7 [month start, next month start). Gross receipts minus refunds = net fee cash flow, can be negative. Not profit or accruals. Cap 5000 entries. Existing partial receipt/refund remains; agreed fee is immutable in RC, negotiated fee amendment workflow deferred. No bank transactions.

## API additions (prefix /api/v1/intermediary; Bearer token + X-Workspace-Id)

- POST/GET `/recruitments/:id/reply-jobs`; POST body `{eventId,code,intent:"APPLY",confirm:true}`
- POST `/reply-jobs/process`, `/reply-jobs/:id/cancel`, `/reply-jobs/:id/draft` body `{confirm:true}`
- GET/PUT `/recruitments/:id/applicants/:aid/cv-text`; PUT If-Match applicant version and `{text,consentConfirmed:true,confirm:true}`
- POST `/recruitments/:id/applicants/:aid/cv-text/read` `{confirm:true}`; `/clear` If-Match and `{confirm:true,consentWithdrawn:true}`
- GET `/retention/preview`; POST `/retention/apply` `{confirm:true,previewHash}`
- POST `/monthly-report` `{month,confirm:true}`
- PUT `/worker-policy` If-Match profile version, `{replyWorkerEnabled,retentionEnabled,confirm:true}`

Total 13 new method/path combinations. 36 Prisma models, 13 migration dirs; old 12 byte-identical. Migration adds only nullable closure timestamp, safe-default profile flags, two RLS tables. No changes to current lockfile. Legacy fee rehearsal also tests migrated profiles default off.

## Remaining gates

Full NestJS/Prisma generation/typecheck, PostgreSQL integration, PowerShell, Flutter analyzer/tests/APK and actual device run must be done on user machine. Real Zalo personal group integration, real Firebase/APNs, full iOS signed build, production HTTPS, PDF/DOCX scan+storage and native file picker, agreed fee amendment workflow, fleet deployment, queue retention and backup governance are not completed. G13 can proceed after Core runtime acceptance while these live/provider gates remain open.
