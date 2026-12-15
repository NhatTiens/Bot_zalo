# Windows acceptance
Keep G6 folder unchanged. Extract G6.1 to new folder, open VS Code and start Docker Desktop. From root PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g61.ps1
```

Optional `-DbPort 55437` if 55436 in use. Fresh synthetic DB tutor_test and isolated Compose project. No modification to existing .env or VPS. Runs npm ci, 108 regression tests, installs backend dependencies, Prisma generate/validate, typecheck/build, starts PostgreSQL, applies six migrations twice, runs six backend integration suites. On success removes test volume; on failure stops test container and retains synthetic volume. Expected 108/108 + 6/6, not yet verified on Windows. Never run tests against production. Save output; send exact error if failure. CI audit and recovery separate. Backend dependencies are not locked in this archive; save generated backend lockfile after verified install.
