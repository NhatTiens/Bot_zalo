# Windows test procedure
1. Back up current project on D (including local Flutter/native changes and .env). Stop current API if necessary. Apply update ZIP into D:\Projects\zalo-auto-tutor-platform, not an extra nested directory. No mobile files in update.
2. Open Docker Desktop. From root run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g91.ps1`.
3. Expect 158/158 root Node tests, Prisma generate/validate, typecheck/build, eight migrations on new tutor_test DB, second migrate no pending, nine HTTP/PostgreSQL tests. Port 55444; optional -DbPort 55445. Isolated random compose project, no .env mutation; success deletes only its own synthetic volume, fail retains it. Existing data is not upgraded by test.
4. To inspect reported security advisories use `npm --prefix apps/api audit` and `npm --prefix apps/api audit --omit=dev`. Do not force-update before compatibility tests. No production release until reviewed.
5. Keep user G8 source changes. The FULL source archive only contains packaged G8 baseline, not local native builds/SDK/Gradle edits. Use UPDATE for existing project. Do not restore sensitive legacy archives into the new project.
