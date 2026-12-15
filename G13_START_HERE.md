# G13A – Admin & Operations Core RC

Extract into D:\Projects\zalo-auto-tutor-platform.

1. `node --test scripts/install-g13.test.mjs`
2. `node scripts/install-g13.mjs --apply`
3. `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13.ps1`
4. After PASS, use the same command with `-LaunchDemo` to open the local dashboard on http://127.0.0.1:3080.

Read docs/G13A/README.md after installing. No customer data, live DB, existing volume, migration or dependency is modified by the installer. The test uses only a newly created synthetic Docker DB. This is a local read-only console, not G13B production administration.

Validation in packaging environment: 215 previous Node regression tests, 9 G13 Node/HTTP mock tests, 6 installer tests PASS. Applied twice on G12.1B reference with HTTP hotfix, second run no-op. No PostgreSQL/Docker/PowerShell runtime or actual browser UI test performed here.
