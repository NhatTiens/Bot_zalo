# G3 local runbook (Windows / Ubuntu)
Use separate G3 folder and isolated DB. No actual user data, no VPS, no real Zalo or real email. Node 22.x and Docker Compose v2. Do not reuse production session or recovery. Compose project is `zalo-auto-tutor-g3`; if G2 is running on the same ports, stop only the G2 local dev services or select other ports and match both URLs. Never use `down -v` on existing data.

1. `npm ci` then `npm test` → expected 49/49. `npm run start:legacy` is historical G1 smoke only.
2. Copy `infrastructure/.env.example` and `apps/api/.env.example` to `.env` in their respective directories. Set distinct random alphanumeric passwords and match app/migrator URLs. G2 runbook has PowerShell copy commands. Keep `.env` private.
3. `npm run backend:install` (first time; verify/persist generated `apps/api/package-lock.json` privately); then `npm --prefix apps/api run generate`, `npm --prefix apps/api run schema:validate`, `npm --prefix apps/api run typecheck`, `npm run backend:build`.
4. `docker compose --env-file infrastructure/.env up -d --wait db`, `npm --prefix apps/api run migrate`, run migrate a second time to verify no pending migration. `npm start`. Check `/health/live`, `/health/ready`, `/api/v1/meta` (phase G3).
5. Test identity via PowerShell (synthetic data, local only):
```powershell
$base='http://127.0.0.1:3000/api/v1'
$email='g3-test@example.invalid'
$pw='Synthetic password 2026!'
Invoke-RestMethod "$base/auth/register" -Method Post -ContentType application/json -Body (@{email=$email;password=$pw}|ConvertTo-Json)
$mail=Get-ChildItem apps/api/data/dev-mail/*.json | Sort-Object LastWriteTime -Descending | ForEach-Object { Get-Content $_.FullName -Raw | ConvertFrom-Json } | Where-Object {$_.to -eq $email -and $_.kind -eq 'VERIFY'} | Select-Object -First 1
Invoke-RestMethod "$base/auth/verify" -Method Post -ContentType application/json -Body (@{token=$mail.token;password=$pw}|ConvertTo-Json)
$session=Invoke-RestMethod "$base/auth/login" -Method Post -ContentType application/json -Body (@{email=$email;password=$pw;deviceLabel='Windows test'}|ConvertTo-Json)
$headers=@{Authorization="Bearer $($session.accessToken)"}
Invoke-RestMethod "$base/users/me" -Headers $headers
Invoke-RestMethod "$base/workspaces" -Headers $headers
```
Mail spool contains plaintext **temporary proof only** (no password), never share or commit; on Unix permissions 0700/0600; on Windows ensure folder ACL restricted to operator. Remove files after reading or expiry; no automatic spool cleanup yet. In Docker container, mail spool is inside container; recommended run API on host for local development. No endpoint to retrieve mail proof. Never expose local service publicly. Actual email provider, delivery retry, anti-abuse are future release requirements.

## Integration acceptance (dedicated test DB)
Stop local dev server if using same port; prepare a separate Compose project (e.g. `-p tutor-g3-test`) with a separate volume/port, DB_NAME=tutor_test, app/migrator URLs matching port, APP_ENV=test. Set environment variables for npm commands to test DB (do not overwrite dev file without backup). Start DB, migrate, `npm run backend:test`. The test process explicitly rejects any non-test DB. Use CI workflow as reproducible reference for variables and steps. Do not run destructive cleanup on dev or production. Tests run sequentially. CI must also pass outage, Docker build and dependency/secret audit. Restore drill separate. Backend lockfile must be committed before marking stable.
