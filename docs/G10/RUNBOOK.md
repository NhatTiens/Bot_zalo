# G10 Runbook – Windows / development
1. Back up current project and DB as appropriate. Extract Update archive into existing `D:\Projects\zalo-auto-tutor-platform`. No mobile/native files are in update. Run Docker Desktop. From project root:
   `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g10.ps1`
2. Expected 170 root tests and 10 real integration suites. Test uses random project, tutor_test at 55446 by default, nine migrations, migrate twice. Optional `-DbPort 55447`. Test creates/deletes synthetic data only; failed test volume retained for diagnosis. G10 suite starts separate worker subprocess in isolated DB and asserts completion. Never point test at live data.
3. `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-g10.ps1` writes full and runtime JSON reports to `reports/`. Nonzero signals findings or audit unavailable. Do not run audit fix --force. Prior G9 log had 13 advisories; exact current advisory list needs actual audit output.

## Optional manual dev smoke
Use existing isolated development/test backend after migration and build, with local DB settings in `apps/api/.env`; do not run against old VPS or production. Use `POST auth/login` with synthetic account, then `GET users/me` and `GET workspaces` to identify owner and PERSONAL workspace. Set G9 config using existing `/tutor-bot/config` API with allowed group `synthetic-g`, enabled true and profile filters. GET worker control then PUT enabled=true with its current If-Match version. POST a synthetic manual event as documented in API.md; do not use real messages for first test.

From a separate PowerShell terminal at root, supply explicit IDs (not tokens):
```powershell
$env:WORKER_OWNER_ID='<user-uuid>'
$env:WORKER_WORKSPACE_ID='<personal-workspace-uuid>'
npm run worker:start
```
The child reads `apps/api/.env` if present. `APP_ENV` must be dev/test, `EXTERNAL_ACTIONS=false`, runtime DB user tutor_app only. Check GET control heartbeat and GET jobs/inbox. Ctrl+C stops process; owner can disable control with current version or use G9 stop. Restarting process reclaims expired leases. No actual Zalo or push network operations.

## Docker / VPS later
`compose.yaml` has opt-in worker profile. Generate backend package-lock with `npm --prefix apps/api install` first (Dockerfile uses npm ci). Only on approved isolated development host, set DB credentials via infrastructure env, WORKER_OWNER_ID/WORKER_WORKSPACE_ID via operator environment, then `docker compose --env-file infrastructure/.env --profile backend --profile worker up -d --build worker`. This brings up worker dependencies, not necessarily API; start API separately if needed. Same existing Compose project name; avoid changing or deleting its existing volumes. Check `docker compose --env-file infrastructure/.env logs worker` and stop using `... stop worker`. No ports published by worker. Systemd example under `infrastructure/worker/` uses local DB and non-root user; edit paths/Node binary/account and test before installation; no actual VPS actions performed. Production still blocked in readConfig.
