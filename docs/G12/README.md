# G12 — Intermediary Platform Core RC

Baseline: G11.1 Core + Flutter Hotfix 1. This release deliberately leaves npm/Flutter manifests and the installed API lockfile untouched; package metadata remains 0.11.0/G10 for compatibility with previous contracts. G12 is identified by this migration and installer, not by a new npm version.

## Install / test (Windows)

Stop API, worker and Flutter. Keep a separate backup of source and existing databases. Extract **G12_Core_Update.zip** into `D:\Projects\zalo-auto-tutor-platform` (contains staging payload, not direct source overwrite). From project root:

```powershell
node --test scripts/install-g12.test.mjs
node scripts/install-g12.mjs
node scripts/install-g12.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g12.ps1 -BuildAndroid
```

Installer refuses modified baseline backend files and conflicting new files; Home is patched by precise anchors rather than replaced. Backup: sibling `G12-backups/g12-*`, manifest lists files and whether they previously existed. If installer refuses local changes, do not bypass: compare the specified file. To restore source while stopped, copy prior files from backup and remove only files listed as newly added by manifest. Never restore an old schema on a migrated database by deleting migration files. Test script uses a fresh isolated synthetic DB port 55452 and does not migrate existing DB. `-SkipBackend` is only for later UI iterations. `npm test` remains historical 170-test suite; `test-g12.ps1` additionally runs G103, G111, G12 and all backend integration suites. Audit with existing `scripts/audit-g10.ps1`; no dependencies changed.

## Use

Account → Create organization → select organization from Workspace dropdown. Organization tab shows dashboard, fee totals and staff for OWNER. Account → Invitations / Account ID shows own UUID and invitations. Owner invites registered UUID, recipient explicitly accepts; OWNER may change/revoke roles using existing G3 API. Recruitment tab → Create recruitment → open → review applicants → shortlist → offer → record confirmed acceptance → assigned. Applicant consent and availability are manually attested, not independently verified. Recruitment code and applicant source reference are pseudonymous identifiers; no student/parent contact, addresses, CV documents, Zalo account secrets or raw messages. Candidate requirements are one normalized subject, grade 0–12 (0 outside school), mode, experience, declared minimum per-session pay and availability confirmation; no actual schedule/calendar import. Candidates are not automatically assigned. Terms are immutable; cancel unused listing and create a new code to change terms. An applicant cannot be re-shortlisted after rejected/withdrawn/declined. No automatic creation of a personal teaching class.

Reopening revokes the old active assignment, preserves history and invalidates a freshly requested reply draft. If the fee has been received, reopening is blocked until a separate financial settlement feature exists. The fee is a fixed agreed integer VND; only manually confirm full actual receipt (zero needs no receipt). No payments, partial receipts, refund, or integration into personal finance. Dashboard includes all-time fees, not a cash ledger.

Reply draft requires active assignment, FILLED and exact class code/explicit APPLY intent; copy only. Never says a message was delivered. Recheck current status before manually sending any copied text. No live intermediary bot, automated outbound messages, or scraping. Existing Zalo/Firebase gates remain separate.

## Permissions

| Role | Read | Create/open/review/applicant | Offer/assign/reopen/cancel/fee | Invite/change staff |
|---|---|---|---|---|
| OWNER | yes | yes | yes | yes |
| MANAGER | yes | yes | yes | no |
| RECRUITER | yes | yes | no | no |
| SUPPORT / VIEWER | yes | no | no | no |

All active organization members can read minimal applicant records and fee summaries. Scope is rechecked after workspace lock; personal workspace denied. 3 new forced-RLS tables; composite foreign keys and partial unique indexes guard one active offer/assignment. Audit logs contain action and resource ID, not applicant details. Organization privacy export, retention/erasure and role-specific read redaction remain pilot gates; do not use with real candidate data until privacy policies and authorized retention are established. No access to personal tutor profiles.

## Remaining gates

Prisma schema validation, full TS build, 12 integration suites and 22 Flutter tests + APK must be run by user. Live Android/iOS API E2E, signed iPhone builds, push, Zalo integration, legal/privacy, restore, load and production are not verified. This is G12 Core, not a commercial release. G12.1 may extend organization profile editing, CV opt-in, organizational data export, fee settlement, richer matching, worker reply preview and role-specific read controls, before G13 admin.
