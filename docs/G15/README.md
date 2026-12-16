# G15 — Internal Pilot / 0.15.0-rc.1

**Scope decision (16/12/2026):** the owner has no Zalo OA/developer GMF permission yet and selected an internal pilot first. Keep live provider integration and outbound disabled. This is an integrated release candidate, not a production release or proof of provider permissions.

## 1. Run on Windows

Prerequisites: Node.js 22.x (22.13+), Docker Desktop running, PowerShell. Extract the release into a separate folder. Preserve the previous repository, config, data and native/signing keys; never overwrite them with demo files.

From the extracted `BOT-ZALO-G15` directory:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g15-pilot.ps1
```

The script installs locked packages, builds the API, starts a newly named disposable Docker DB on loopback port 55478, applies the existing 16 migrations, runs a synthetic smoke and then starts the real API and worker loop alongside Web at `http://127.0.0.1:3083`. Other ports: `-DbPort 55488 -WebPort 3088`. The temporary login is printed in the same terminal, not a real Zalo login. Keep it private. The database is for synthetic records only and is deleted when the demo exits. `Ctrl+C` stops it. `-SmokeOnly` runs the smoke and exits. The Node smoke ran independently here on PostgreSQL; the PowerShell/Docker wrapper awaits execution on Windows.

After signing in to the temporary account:

1. Select the personal workspace. Open **Kết nối nguồn tin**. Bot and Worker are enabled for synthetic group `synthetic-g`, sender `synthetic-s`; GMF remains disabled.
2. Open `docs/G15/manual-demo.json` and copy the message to the form, using `g15-demo-001`, `synthetic-g`, `synthetic-s` respectively. Click **Đưa một tin vào hàng đợi** and confirm only the synthetic content. No Zalo send is performed.
3. Wait a few seconds, click **Cập nhật trạng thái**; one job should move from pending to done. Check **Lịch sử Bot** and **Thông báo**. Reuse the same event ID and exact content: no duplicate job should be added.
4. Open **Phân tích tin** to preview independently. For eligible results, **Tạo nháp phản hồi** creates a text draft only, with no delivery. Check the inbox/mark read. Stop Bot/Worker in **Bot & bộ lọc** and observe readiness blockers. Re-enable only on the synthetic workspace.

For existing local API/database use [G15.2](../G15.2/README.md). Do not run historical installers over the integrated repository.

## 2. Acceptance matrix

| Gate | Scope | Evidence status |
|---|---|---|
| G15.1 integrated local baseline | Historical checksum fixture, full regression, metadata, 16 migrations | PASS local |
| G15.2 authorized/manual pilot | Manual input, worker loop, queue, dedup, exact/redacted status, signed synthetic inbound | PASS local; actual provider disabled |
| Parser/matching/inbox/draft | Reused existing logic, HTTP integration, Web UI approval and inbox read | PASS on synthetic data |
| Admin/security controls | Roles, RLS, global stop, revoked sources, invalid signatures, expired replay, changed-event conflict | PASS on synthetic DB; not an independent security audit |
| Small load smoke | 12 simultaneous replay requests and 24 distinct signed synthetic events with bounded concurrency | PASS in local environment; not capacity/SLO guarantee |
| Database outage/restart | API ready 200→503→200, liveness stays 200 | PASS locally |
| Browser | Chromium desktop and 390px viewport; actual UI with synthetic upstream; actual Web proxy/API smoke separately | PASS local; no real mobile device |
| Logical encrypted backup/restore | Existing script + new Linux CI recovery job | CI/Windows execution pending (missing Docker/pg_dump/pg_restore locally) |
| Windows launcher and container build | Added guarded Windows launcher; CI Docker build | Pending actual Windows/Docker execution |
| Android/iOS builds, device tests, store | Existing mobile workflow; true devices and publication gates | Deferred outside internal pilot |
| OA/GMF live authorization/delivery | Explicitly disabled, operator flag false | Deferred per owner decision |
| Production, payments, beta with real data | TLS, deployment/independent security, privacy and rollback, approval | Not in this internal pilot; G16 blocked |

See [verification results](VERIFICATION.md). Do not equate local synthetic checks with production or officially verified delivery. The original G15 roadmap has broader alpha/beta/security/store gates; they remain explicitly unapproved beyond this internal scope.

## 3. Repeat test commands

```powershell
npm ci
npm test
npm --prefix apps/api ci
npm --prefix apps/api run generate
npm --prefix apps/api run schema:validate
npm --prefix apps/api run typecheck
npm --prefix apps/api run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g15-pilot.ps1 -SmokeOnly
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g151.ps1
```

GitHub CI jobs are configured for complete offline tests, isolated backend and admin PostgreSQL tests, small load smoke, DB outage, dependency audit, customer browser, and separate synthetic encrypted backup/restore. These CI configs are written but remote runs have not been triggered. `scripts/g15-admin-db.mjs` requires `G15_ADMIN_DISPOSABLE=true`, test mode and a pristine migrated `tutor_test` database. Never set these flags in a real deployment. `infrastructure/test-g15-recovery.sh` requires Docker, creates two new disposable projects, validates the restored synthetic data and refuses restore over nonempty target. Real Android/iOS are separate from Chromium viewport tests.

## 4. Operations and rollback

- Never put real Zalo tokens or passwords in code, logs, Git, or screenshots. Do not use personal-session extraction or QR automation for the pilot.
- Stop new jobs with Bot/Worker toggles or admin global pause. Worker checks authorization again before processing. Review queue count and heartbeat before resuming. Replays acknowledge existing jobs, not new actions. `DONE` means processing ended, not acceptance of a tutoring class by anyone.
- The pilot launcher uses loopback and a distinct Docker project. Do not change bind address to public. No migrations were added or edited in G15; rollback code by retaining the previous clone, not by changing migration history. Test on a fresh directory and database first.
- G16 / real deployment requires a verified native/device and recovery gate, an independent security review, consent/retention and incident procedures, and explicit owner approval. For official OA later, follow the authorization runbook. No paid VPS is needed for this local pilot.
