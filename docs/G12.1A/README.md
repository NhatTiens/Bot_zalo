# G12.1A — Intermediary Completion RC

Base: G12 Core + Flutter Hotfix 1. Extract this update into the existing project root (not the source reference). Stop local API/worker/mobile. Do not change existing lockfiles, native Android/iOS settings or DB. Install and test:

```powershell
cd D:\Projects\zalo-auto-tutor-platform
node --test scripts/install-g121.test.mjs
node scripts/install-g121.mjs
node scripts/install-g121.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g121.ps1 -BuildAndroid
```

Docker Desktop must be running. Uses separate synthetic DBs on 55452 (full HTTP suite) and 55454 (nonempty upgrade rehearsal); existing DB untouched. The installer writes only 12 checked source files, copies old changed files into sibling `G121-backups`, and rejects modified base/payload. The ZIP also provides dedicated scripts, fixtures and this document. Source rollback does not reverse a migrated DB; do not migrate the real DB until backup, audit and test acceptance. Existing data is not migrated by installer. Test results expected: 205 logic, 6 installer, 12 HTTP top-level (G12 extended), upgrade rehearsal PASS, 25 Flutter, analyzer zero, APK success. `-SkipBackend` is only for rechecking Flutter after successful full backend/rehearsal tests.

## Features and decisions

- Internal organization profile (display name, area, description); owner/manager edits, not public, does not rename Workspace. No personal details in free text.
- Partial receipt/refund records in append-only ledger, 100 entries per assignment. `netFeeVnd` in [0,feeVnd]. Full G12 receipt is still supported, recording outstanding amount. Backfill old fully paid rows with original receipt date and null actor. Reopen only when net=0. These are records of actual money movements, not payment processing. No arbitrary fee adjustment/waiver or partial outstanding debt write-off. Owner/manager only writes and views detailed ledger; other staff can still see G12 aggregate and assignment totals.
- Strict `If-Match` on all writes except aggregate export (confirmed POST); reload after an ambiguous failure, do not retry automatically. Organization scope locks workspace and revalidates membership.
- Applicant read restricted to OWNER/MANAGER/RECRUITER by API and RLS. Support/Viewer dashboard shows no applicant count and no applicant list. Ranking based on 6 declared conditions (ties share rank), not automatic selection. Only active candidate applications ranked. No access to personal Tutor workspace.
- Optional structured CV summary (education, major, self-declared teaching certificate) requires separate confirmed consent. Can clear summary when consent is withdrawn. No document upload, raw CV, contact details or automatic matching based on CV.
- Owner/manager can redact closed, non-assigned applicant after withdrawal: replace alias/source reference, clear details and CV, record redaction timestamp; retain opaque ID, status, consent timestamp and audit/financial history. This is minimization of current records, not complete erasure of backups or old copies. Active offer/assignment must be resolved first. No automatic retention deletion.
- Aggregate JSON export via clipboard; no candidate names, aliases, CV, ids or raw text. No raw organization DB export or file integration in this stage.
- Real Zalo, Firebase/APNs, file CV storage, automated retention, intermediary worker and payment integrations are NOT implemented/verified here. Do not use real applicant data before privacy/security acceptance.

## New API routes (prefix /api/v1/intermediary)

| Method | Path | Access/body |
|---|---|---|
| GET | /profile | Active org membership |
| PUT | /profile | Manager/owner, If-Match; displayName,area,description |
| POST | /summary-export | Manager/owner; confirm:true |
| GET | /recruitments/:id/ranking | Recruiting roles |
| POST | /recruitments/:id/applicants/:aid/cv | Recruiting roles, If-Match applicant version; SAVE/CLEAR with explicit consent |
| POST | /recruitments/:id/applicants/:aid/redact | Manager/owner, If-Match applicant version; confirm:true,consentWithdrawn:true |
| GET | /recruitments/:id/assignments/:aid/fees | Manager/owner |
| POST | /recruitments/:id/assignments/:aid/fees | Manager/owner, If-Match recruitment version; kind RECEIVE/REFUND,amountVnd,confirm:true |

For CV SAVE: action,confirm,consentConfirmed,education (STUDENT/BACHELOR/MASTER/DOCTOR/OTHER),major,hasTeachingCertificate. CLEAR: action,confirm,consentWithdrawn. For finance: confirm only after actual payment/refund. Role and workspace checks enforced by backend, not just UI. Verify Flutter and database runtime on Windows. G12.1B remaining: document storage policy, retention workflow, durable intermediary worker simulation, advanced revenue breakdown/waivers, native exports, device E2E.
