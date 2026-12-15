# G12.1B HTTP test Hotfix 1

Apply only to an already installed G12.1B. Stop tests and API processes first. Back up the three overwritten files if locally edited. Extract into the project root.

The extended intermediary HTTP fixture exceeds the shared protected IP limit (120 per 60 seconds). The patch starts a fresh Nest application at the CV/retention phase, preserving the synthetic PostgreSQL database and existing sessions. It also bounds the calls per phase to 110 and explicitly fails on unexpected HTTP 429. All original business assertions remain. No production source, migration, dependency or limiter settings are changed. The payload and manifest hash are synchronized.

Run `node --test scripts/install-g121b.test.mjs`, then `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g121b.ps1 -BuildAndroid`. Do not use `-SkipBackend` for this retry.

Local validation: Node regression and installer tests, syntax check, fixture split/static verification. HTTP/PostgreSQL and Flutter must still be tested on Windows. Existing failed synthetic volume may be retained for diagnosis; no volume removal is performed by this hotfix.
