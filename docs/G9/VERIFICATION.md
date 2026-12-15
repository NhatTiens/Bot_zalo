# G9 Verification
- G8 Hotfix SHA256 verified.
- Node 22.16.0: `npm test` 149/149 pass (130 existing + 19 new). Offline sample CLI executed.
- Strict TypeScript check for pure bot rules and imported domain rules: pass. Syntax transpilation of backend TypeScript (30 files): pass. This does not establish full semantic build with NestJS/Prisma.
- HTTP/PostgreSQL integration test authored and JS syntax checked; Docker, PostgreSQL, PowerShell and Flutter are not installed here. Prisma validation, migration execution, full backend typecheck/build and integration suite not executed here. G9 RC remains unverified until user runs test-g9.ps1.
- G8 Hotfix user-specific native and Dart fixes are not present in the original archive; update ZIP excludes entire apps/mobile tree to preserve user edits. Full source archive contains original G8 mobile sources.
- No VPS or Zalo account touched. No live sender, credentials or personal data included.
- Scope limits and G9.1 application lifecycle gate: README.md.
