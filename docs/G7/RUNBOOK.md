# G7 runbook — Windows
Extract G7 into new directory; leave G6.1, legacy PWA and VPS intact. Start Docker Desktop. Node 22.x.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g7.ps1
```
Expected 124/124 regression and 7/7 HTTP/PostgreSQL suites. Six migrations, fresh tutor_test, default port 55437. `-DbPort 55440` if occupied. The script runs in child PowerShell; does not edit existing .env. If no backend lock exists it resolves dependencies and creates local lockfile; review/commit lock. After successful HTTP tests run separate recovery rehearsal:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-recovery-g7.ps1
```
Default source port 55438, target 55439; override `-SourcePort 55441 -TargetPort 55442` if needed. Requires backend dependencies already installed. Creates synthetic fixture in isolated project, encrypts actual custom pg_dump, restores in fresh target, compares one student/one class/250000 VND, verifies revoked sessions/challenges, unscoped RLS and rejection of repeated restore. Only its synthetic projects/temporary file removed. Expected `G7 RECOVERY PASS`. No production data involved. Both scripts need actual runtime validation. Full Docker build, CI, security scan and future production recovery remain separate gates.

## Optional legacy analysis
On old iPhone PWA use Báo cáo > Sao lưu and save original JSON privately. Never remove app or original file. Local PC:

```powershell
node migration-tools/analyze-v6.mjs "C:\private\legacy-backup.json" 2027-01-01 "C:\private\legacy-report.json"
```
Use a chosen cutover date (example only), new output path outside repository. Inspect report counts/legacyReceiptsTotalVnd, excluded classes and `starterCandidate`; do not treat candidate as full migration. Manually save reviewed candidate as a separate JSON only if desired. Preview/apply through G7 API after fresh reauth, import only into empty personal teaching workspace. Schedule hours and historical finance must be separately reconciled; do not overwrite old backup.

## Operator backup (development/test only)
On same trusted local machine, select exact Compose db container using `docker compose ps db`; do not use arbitrary production container. Generate backup key once in a protected environment (store in password manager/secret store separately; do not paste into chat, commit or lose it). Example key generation: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set BACKUP_KEY securely in local terminal, then:

```powershell
node scripts/db-backup.mjs backup <container-id> C:\private\dev.zatbak
node scripts/db-backup.mjs verify - C:\private\dev.zatbak
```
Use new output path. Only encrypted backup is written. `verify` authenticates envelope/checksum, not recoverability. Restore test tool only accepts tutor_test source and new `tutor-g7-recovery-*` empty test target with explicit `RESTORE_EMPTY_TEST`; use rehearsal above. Never copy development archive to real production or restore live data. Preserve GUARDIAN_CONTACT_KEY separately for authorized recovery of contact ciphertext; archive does not include secrets in .env. No production retention/scheduling/offsite implementation. Keep private files out of source control.
