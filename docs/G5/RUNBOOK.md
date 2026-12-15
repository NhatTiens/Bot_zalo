# G5 acceptance (Windows)

Use separate extracted G5 directory; do not overwrite working G4 or its .env. Node 22.x and Docker Desktop already used in G4. Run in a new terminal at repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g5.ps1
```

The script uses a random project and separate port 55434, creates synthetic `tutor_test`, does not modify .env, installs backend dependencies (or uses lock if present), validates Prisma, typechecks, builds, applies all 4 migrations twice, runs root test and 4 HTTP/DB integration tests, then removes only its own newly-created synthetic test volume on success. On failure it stops its project and keeps its volume. If port occupied pass `-DbPort 55435`. Do not use `down -v` on existing G4/dev project. Backend lockfile from user's validated G4 may be copied and refreshed with npm install (root version change only); dependency choices unchanged; this ZIP has no backend lockfile because registry unavailable during build.

Expected root: 79 pass, 0 fail. Expected backend: 4 pass, 0 fail (G2,G3,G4,G5). Do not mark successful until actual output. G3 fix is already included; no manual overwrite needed. Logs may contain expected 4xx/503. Return full failing section and relevant HTTP status if any. The script has not been run in this environment because Windows/Docker/npm registry unavailable. It is a convenience script; the commands can be run manually if needed.

For local dev (not test): configure distinct .env credentials per G4 runbook and use separate Docker project, port and database tutor_dev. Back up any existing dev DB and keep guardian encryption key before applying migration. Do not run HTTP integration suite on tutor_dev. Existing G4 database can be migrated with `npm --prefix apps/api run migrate` after backup and stopping writers, but first test against a fresh isolated DB. Migrations 1–3 unchanged; only 4th added. No down migration; restore prior database backup and G4 code if necessary. Do not start old code against newer schema as rollback strategy.

Remaining release gates: real G5 HTTP/DB tests, CI, dependency audit, Docker build, outage/recovery, restore, load and privacy/security. G5 does not deploy on VPS or connect Zalo. Calendar actual is backend-only; Flutter later.
