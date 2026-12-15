# G4 acceptance runbook
Extract in a new folder. Node 22.x, Docker Compose v2, registry access. Do not overwrite G3 or production. Use synthetic data only. New Compose project name `zalo-auto-tutor-g4`; stop old local service or set a separate port and both DB URLs. Never run `down -v` on existing data.

1. `npm ci` then `npm test` — expected 62/62. `start:legacy` is historical G1 only.
2. Copy infrastructure/.env.example and apps/api/.env.example to .env in each directory. Set distinct random alphanumeric passwords and matching URLs. Optional GUARDIAN_CONTACT_KEY is 64 hex characters, generate locally using `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`; put only in API .env, never commit or send the key. Keep key separately and securely; changing/losing it makes old encrypted contacts unreadable. Local host API recommended (Compose API environment does not forward optional guardian key by default).
3. `npm run backend:install`; persist generated apps/api/package-lock.json; `npm --prefix apps/api run generate`; `npm --prefix apps/api run schema:validate`; `npm --prefix apps/api run typecheck`; `npm run backend:build`.
4. `docker compose --env-file infrastructure/.env up -d --wait db`; `npm --prefix apps/api run migrate` twice; `npm start`. Check health/live, health/ready (all 14 forced RLS tables), api/v1/meta phase G4. Migration uses trusted btree_gist extension available in standard Postgres16 distribution; verify in target DB. G2/G3 migrations unchanged. No destructive rollback; stop writers, backup before migration, restore isolated previous baseline if needed.
5. Use G3 RUNBOOK PowerShell register/verify/login. Get personal workspace from GET /workspaces, set header.
```powershell
$headers['X-Workspace-Id'] = (Invoke-RestMethod "$base/workspaces" -Headers $headers).items.Where({$_.kind -eq 'PERSONAL'})[0].id
$profile=Invoke-RestMethod "$base/profile" -Headers $headers
$headers['Idempotency-Key']=[guid]::NewGuid().ToString()
$student=Invoke-RestMethod "$base/students" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{alias='Test student'}|ConvertTo-Json)
$headers['Idempotency-Key']=[guid]::NewGuid().ToString()
$class=Invoke-RestMethod "$base/classes" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{studentId=$student.id;name='Toan 11';startDate='2026-12-10';priceVnd=200000;billingPolicy='EARNED_SESSION'}|ConvertTo-Json)
$headers['If-Match']='"'+$class.version+'"'
$headers['Idempotency-Key']=[guid]::NewGuid().ToString()
Invoke-RestMethod "$base/classes/$($class.id)/status" -Method Patch -Headers $headers -ContentType 'application/json' -Body (@{status='PAUSED'}|ConvertTo-Json)
Invoke-RestMethod "$base/classes/$($class.id)/revisions" -Headers $headers
```
6. Dedicated `tutor_test` database and distinct Compose project/volume. See G3 runbook and CI variables. Start DB, migrate, `npm run backend:test`. Tests explicitly reject non-test DB; G4 synthetic test sets random encryption key itself. Test includes cross-workspace request denial, RLS no scope/wrong owner, fee effective date, duplicate create, stale version, terminal status, blocked archive, ciphertext and direct overlap constraint. Run outage test, dependency/security audit and Docker build as CI. Review output and attach evidence. Do not mark runtime gate PASS based only on offline test.
7. G5 depends on proven runtime identity and G4 data constraints. Before production: consent, privacy fulfillment, retention, key rotation/recovery, security reviews, migration restore, real integration tests. No deployment requested or performed.
