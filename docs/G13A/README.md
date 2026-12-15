# G13A – Admin & Operations Core RC

## Scope
Separate local-only read-only Admin Web (Node HTTP + HTML/CSS/JS, existing pg package). Real database statistics through exactly three SQL functions. No new Prisma migration or application change. Existing 13 migrations and Flutter build are preserved. UUIDs and status only in account and workspace lists. No email, name, private messages, CV, session hashes, push token or financial amounts. Aggregate counts of user status, workspace kind/status, queue state, enabled policies, recent Tutor heartbeat, privacy requests, and 24h audit events. Host metrics are sampled on the machine running Admin; API readiness is an independent loopback probe, not proof the same DB is used. Intermediary worker enablement is not a heartbeat.

## Install / test
Use the G13 update ZIP, extract into project root, stop previous test processes and run:
```
node --test scripts/install-g13.test.mjs
node scripts/install-g13.mjs
node scripts/install-g13.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13.ps1
```
The script runs prior 215 logic tests, 9 new G13 tests and installer tests, then a fresh Docker PostgreSQL test on port 55460. It applies the 13 existing migrations using psql, inserts strictly synthetic data, provisions reader roles and checks the real restricted reader plus HTTP. It does not touch an existing database or volume. It does not run the previous NestJS integration/Flutter suites because their source and dependencies have not changed. Use `-SkipDatabase` only for Node-only checks; that is not full acceptance. The existing verified API lockfile is required and `npm ci` is used only if the existing pg installation is missing.

## Demo
```
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13.ps1 -LaunchDemo
```
Open the local URL and enter the generated demo token printed in the console. Keep that terminal running; Ctrl+C stops. The data are synthetic, not real customer data. If interrupted and cleanup does not run, inspect the exact printed Docker project before removing its resources. Do not run general docker prune commands.

## Optional, explicit provision on a development database
Do not do this before synthetic tests pass. Only for an isolated local `tutor_dev` with migrations already applied. Never use live customer data in this development release. Check the actual Docker project and DB name first. No automatic provision, no existing role password reset. `infrastructure/admin-g13/provision.sql` intentionally fails transactionally if either dedicated role already exists. It creates a non-login scope role with column-level SELECT and scoped RLS read policies, a separate non-login reader role, and three fixed SECURITY DEFINER functions owned by the scope role (not the migrator). Existing application policies remain unchanged. Reader gets only EXECUTE and schema usage. The role must be enabled with a strong password interactively by the migrator. Roles are cluster-global: use only a dedicated isolated cluster. Example assuming the existing compose project uses the standard name and `infrastructure/.env`:
```
docker compose --env-file infrastructure/.env ps
# Verify this is the intended isolated dev DB first.
docker compose --env-file infrastructure/.env cp infrastructure/admin-g13/provision.sql db:/tmp/g13-provision.sql
docker compose --env-file infrastructure/.env exec db psql -U tutor_migrator -d tutor_dev -v ON_ERROR_STOP=1 -f /tmp/g13-provision.sql
docker compose --env-file infrastructure/.env exec db psql -U tutor_migrator -d tutor_dev
```
Inside psql, set a strong password with `\password tutor_ops_reader` (prompted, not command history), then `ALTER ROLE tutor_ops_reader LOGIN;` and `\q`. Do not share or upload the password. If setup fails, stop; do not grant tutor_app/migrator credentials to the console. Use a local PowerShell terminal to enter the reader password without echo and generate an admin token:
```
$reader = Read-Host 'Reader password' -AsSecureString
$plain = [System.Net.NetworkCredential]::new('', $reader).Password
$encoded = [uri]::EscapeDataString($plain)
$env:G13_DB_URL = "postgresql://tutor_ops_reader:${encoded}@127.0.0.1:55432/tutor_dev"
Remove-Variable reader,plain,encoded
$env:G13_ADMIN_TOKEN = (& node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")
$env:G13_PORT = '3080'
$env:G13_API_PORT = '3000'
Write-Host $env:G13_ADMIN_TOKEN
try { node apps/admin-web/server.mjs } finally { Remove-Item Env:G13_DB_URL,Env:G13_ADMIN_TOKEN -ErrorAction SilentlyContinue }
```
Adjust database/API ports to match your isolated dev environment. No plaintext credential files are needed. Never expose HTTP port 3080 publicly. No TLS, no remote administration, no proxy support. To disable reader access, connect as migrator to the verified local cluster and run `ALTER ROLE tutor_ops_reader NOLOGIN;` then stop console; NOLOGIN alone does not terminate existing sessions. Do not remove roles or policies blindly.

## Acceptance and limits
Admin uses independent random 256-bit token, login throttling, one 15-minute session, SameSite Strict HttpOnly cookie, exact loopback Host/Origin, CSP, no CORS, no browser token persistence, safe local access log. It is not multi-admin RBAC or MFA. Logs are stdout, not immutable or persisted by default. No account locking, emergency stop, support-ticket mutations, remote process control, backup/restore button, live provider monitoring or production TLS. These require G13B security design, explicit authorization, audited mutation APIs and real integration tests. SQL queries scan operational metadata with timeouts; not intended for high-scale production. Do not interpret enabled policies as actual worker uptime. Docker/PostgreSQL runtime is unverified until local suite succeeds.
