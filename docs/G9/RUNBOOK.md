# G9 runbook (Windows)
Preserve the successful G8 mobile project in `D:\Projects\zalo-auto-tutor-platform`. Back up the folder (including local native shells and .env). Stop local backend and close editing processes. The separate G9 update ZIP contains only changed/new backend/root/docs/test files, not mobile files or secrets; extract into the existing root. Do not overwrite native folders with the full ZIP. Full archive is a reproducible source fallback based on the G8 Hotfix archive, not a copy of your local native config.

```powershell
cd D:\Projects\zalo-auto-tutor-platform
npm test
node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/simulate-g9.mjs examples/G9/message.txt
```
Expected 149/149 tests. Offline simulator uses explicitly synthetic empty calendar, not your real calendar. Expected REVIEW, PROPOSED_SCHEDULE, two slots 19:30–21:00.

Start Docker Desktop then:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g9.ps1
```
Uses isolated test PostgreSQL port 55442, random project/password, no .env edit. Installs dependencies, generates and validates Prisma, typechecks, builds, migrates twice and runs 8 backend suites. On success only this synthetic project volume removed; failure retains its own volume. Alternate `-DbPort 55443`. Expected tests 149 pass 149 fail 0 and backend tests 8 pass 8 fail 0. Do not run docker system prune --volumes. If desired rerun G7 recovery script on isolated database; G9 migration now included.

For API exploration start the existing `scripts/start-mobile-dev.ps1` (fresh synthetic backend) in separate PowerShell. Register/login with G8 or auth API; use the token and personal workspace ID from `GET /api/v1/workspaces`. API examples in API.md; do not paste tokens into chat. Configure via PUT with current If-Match; then POST /simulate; optional POST /history and /draft. No Zalo account connection required. Existing app does not display bot screens yet.

Do not migrate real database or deploy to VPS until integration acceptance. Do not run `flutter clean` or regenerate Android/iOS for G9. If full archive used, preserve local mobile files manually or use update ZIP instead.
