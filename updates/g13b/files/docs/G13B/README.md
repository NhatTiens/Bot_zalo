# G13B.1 – Admin Control local RC

Requires G13A (already verified). New independent local admin on http://127.0.0.1:3081; G13A remains unchanged on 3080. No Flutter changes, no package or Prisma dependency changes. All 13 product migrations stay unchanged. SQL provisioning is opt-in after G13A, not a Prisma migration; creates 3 restricted roles, `ops_g13b` schema, one audit table and three fixed functions. Use ONLY disposable test DB for this RC. Do not provision production.

## Apply and test (Windows PowerShell)
Stop previous G13A demo with Ctrl+C, then extract ZIP at project root. Run in a dedicated PowerShell (test script sets DB environment variables):

```
node --test scripts/install-g13b.test.mjs
node scripts/install-g13b.mjs
node scripts/install-g13b.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13b.ps1
```

Docker Desktop must be running. Test DB port 55462, unique Docker project `tutor-g13b-test-...`; 13 migrations applied with SQL, both G13 provisioning scripts applied, synthetic fixtures only. Failed volumes retained; successful run removes only its own volume. Audited `apps/api/package-lock.json` must already exist; do not replace it with a reference lock. No need to rebuild APK. For Node/mock-only checks use `-SkipDatabase` (not acceptance).

```
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13b.ps1 -LaunchDemo
```

Open http://127.0.0.1:3081. The terminal displays temporary test IDs `super`, `operator`, `support` and separate random tokens. Do not send them or commit them. The demo uses the same disposable DB after the tests (workers already stopped and one account has had sessions revoked). Log in separately as each role, verify UI and permissions, use UUIDs from lists, verify audit. Choose a fixed reason and re-enter the current admin token for each operation. Ctrl+C to stop; if interrupted cleanup is not guaranteed, use only the printed synthetic project name for diagnosis, never broad Docker prune. Login config is in process environment as SHA256 hashes of random 256-bit tokens; not passwords or customer credentials. No live admin account management screen: change config offline and restart to rotate/revoke credentials; all in-memory sessions then expire. One session per admin, 15-minute absolute TTL, 10 login/reauth attempts per minute shared by localhost. All writes serialized by one server instance. Use one process only. No Internet exposure, reverse proxy, shared machine, MFA or production SSO.

## Permission matrix
- SUPER: read G13A metadata, suspend verified ACTIVE user, unsuspend only verified SUSPENDED user whose last G13B state action is SUSPEND, revoke sessions for ACTIVE/SUSPENDED, stop workspace, recent audit.
- OPERATOR: read G13A metadata, stop workspace, recent audit. SQL login cannot execute account mutation function.
- SUPPORT: G13A reader only. No action or detailed admin event access.

Account suspension blocks subsequent identity/runtime checks; lock aligns with existing user row lock. All three account actions revoke all unrevoked sessions, including on unlock. Cannot promote PENDING, DELETION_PENDING or DELETED. Other organization members may still have their own rights. No deletion. Never restore old session tokens. Stop personal disables worker_controls.enabled; stop ORG disables reply_worker_enabled and retention_enabled, increments version when changed, holds workspace lock. Existing Owner can turn policy on again; no permanent system-wide stop, no OS process kill, no guarantee of canceling already in-flight external push. No changes to Bot settings, jobs, financial or CV contents. No automatic resume.

## API (local only)
`POST /api/login` {id,token}; `GET /api/me`; `POST /api/logout`; `GET /api/snapshot`, `/api/accounts?after=UUID`, `/api/workspaces?after=UUID`, `/api/audit` (last 100 committed events). `POST /api/action` exact {requestId,target,action,reason,token,confirm:true}, action SUSPEND / UNSUSPEND / REVOKE_SESSIONS / STOP_WORKSPACE; reason SECURITY / INCIDENT / USER_REQUEST / MAINTENANCE / TEST. POST requires matching Origin. Token not forwarded to database or logged. Fixed SQL queries, explicit roles and RLS scope. DB records committed action and request UUID atomically; duplicate UUID causes full rollback and HTTP 409 (not replay). If 503/timeout or connection loss, inspect audit and current state before retry. DB logs successful actions only; login/denials and request failures are structured stdout, not persistent audit. Audit records administrative ID and role, target UUID, reason code, timestamp, affected count. The service trusts its own local process to associate configured admin ID with SQL role; database does not independently authenticate each human, and database superuser can change audit. No external tamper-resistant storage. Never share database role passwords. Do not turn on LOGIN for scope roles.

## Remaining G13B.2 work
Persistent global emergency gate integrated into runtime and workers, support case workflow, backup inventory/restore drill control, alerting, admin lifecycle UI/MFA and external audit retention. Production deployment/security review in G15. Zalo/Firebase real gates remain. This is a bounded local control RC, not all of G13B or ready for customer data.
