# Zalo Auto Tutor Platform — 0.15.0-rc.1 — G15 controlled pilot

Local development and synthetic acceptance **only**. 36 Prisma models; 16 migrations. Manual authorized input and conditional OA/GMF inbound; no Zalo QR automation, no automatic Zalo outbound, no payments or production deployment. Provider delivery, device, full recovery and beta gates remain separate.

## Run the internal demo (Windows, Node 22 + Docker Desktop)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g15-pilot.ps1
```

This creates a fresh synthetic DB and temporary login, runs the integrated pilot at `http://127.0.0.1:3083`, and never connects to Zalo. No VPS required. See the G15 runbook before running.

## Quick checks (Node 22.x, >= 22.13)

```sh
npm ci
npm test
npm --prefix apps/api ci
npm --prefix apps/api run generate
npm --prefix apps/api run schema:validate
npm --prefix apps/api run typecheck
npm --prefix apps/api run build
```

`npm test` discovers all offline/mock/installer tests (not PostgreSQL-only suites). See [G15 acceptance and runbook](docs/G15/README.md) for the remaining test matrix, disposable DB setup and release blockers. See [G15.2 connection pilot](docs/G15.2/README.md) for the Web connection screen, safety controls and authorized source configuration. G15.1 CLI remains available; see [G15.1](docs/G15.1/README.md).

Do not apply historical installers over this integrated baseline. Never put real credentials in the archive or test DB. Keep the previous deployment intact until owner-approved rollout.
