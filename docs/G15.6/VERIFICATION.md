# G15.6 verification — local engineering gate
Baseline reconstructed from archived G15.3/G15.4 RC2 source + G15.3/G15.4 migration hotfix + G15.5 OA Direct patch. User's current Windows working tree was not directly available.
- Node.js 22.22.0 (Linux), TypeScript locked in project: build PASS.
- Offline regression on Node.js 22.22.0: **442 tests, 442 pass** (8 G15.6 tests).
- PostgreSQL 16.16, isolated loopback database with app/migrator roles: **18 migrations applied**, second deployment reports no pending migrations.
- Actual Nest HTTP/PostgreSQL suite, sequential, Node.js 22.22.0: **17 tests, 17 pass**, including G15.5 and G15.6. Provider HTTP mocked; tests include scope, group Beta fixture, profile and capability mismatch, duplicate same message, duplicate class, in-flight stop and stop/resume, pending retry, source revoke, no push.
- Patch checked and applied on a fresh reconstructed G15.5 worktree; G15.6 unit tests pass on that worktree.
- Windows launcher source provided; PowerShell/Docker Desktop end-to-end not executed in this Linux workspace. Windows test command must pass on operator's machine.
- Actual Zalo Bot Token, group capability and live messages have NOT been tested in this workspace; do not mark G15.6.5/G15.6.6 PASS without operator evidence. No credential requested or embedded.
- No public webhook, no production approval, no personal QR session, no passive whole-group read, no automated send. Pilot polling has a consuming-stream loss window at crashes/restarts and disposable storage; see README.md.

## Webhook preflight hotfix
- Reconstructed baseline exactly matches the previously delivered G15.6 patch (reverse apply check).
- Node.js 22.22.0, build PASS; offline regression **445/445 PASS**, including **11/11 G15.6 tests**. Three additional cases cover sanitized diagnostics, opt-in status-read fallback, and mandatory blocking for active webhook or ineligible errors.
- Launcher JS syntax and Git diff checks PASS. No schema/dependency changes, no changes to the worker scope or outgoing action policy.
- The original DB/API verification above is from G15.6 before this hotfix. The Windows launcher and actual provider response still require operator testing. The exact original provider HTTP status/error code is not yet established; the hotfix does not guarantee that pairing will succeed.
