# G13B.1 local RC

Extract into existing G13A project. In a dedicated PowerShell terminal, with Docker Desktop running:

```powershell
node --test scripts/install-g13b.test.mjs
node scripts/install-g13b.mjs
node scripts/install-g13b.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13b.ps1
```

For disposable demo, add `-LaunchDemo` to final command. Open http://127.0.0.1:3081. Keep demo tokens private. Read `docs/G13B/README.md` after installation. No production database or APK changes. Real PostgreSQL/PowerShell/browser tests pending.
