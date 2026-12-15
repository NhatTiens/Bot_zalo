# G14C.1 Glass theme

Apply after G14C.1 Customer Web installation. Stop the local Web process (Ctrl+C). Extract into the existing project root. The patch replaces only the known CSS, HTML theme-color, PWA manifest colors and their installer payload/checksums. No API, JavaScript application logic, Flutter, database, or dependency changes. Default dark graphite, mint accents, CSS gradients, no external assets. On mobile, horizontal navigation stays in its own scroll area; reduce-motion and blur fallback included.

```powershell
node --test scripts/install-g14glass.test.mjs
node scripts/install-g14glass.mjs
node scripts/install-g14glass.mjs --apply
node --test scripts/install-g14c.test.mjs tests/g14c-web.test.mjs
node tests/g14c-browser-fixture.mjs
```
Open the printed localhost URL and enter any valid-format demo email and nonempty dummy password. Fixture only, no real account credentials. Stop with Ctrl+C. For real synthetic DB demo use `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14c.ps1 -LaunchDemo` instead. Do not run both on the same port. Restart the web server to load the new assets; browser cache refresh if needed.

Installer accepts only the original or new known hashes, normalizes CRLF for comparison, copies originals to a sibling `*-glass-backup-*` directory, refuses local modifications and verifies payload hashes. No forced overwrite. Preserve backup for rollback; restore all eight affected files together if necessary, while the web server is stopped. Do not re-extract old G14C.1 zip over the themed project, as that would replace its installer payload/manifest with older versions.

Verification in packaging environment: 5/5 new installer tests, 6/6 existing installer tests and 8/8 existing web proxy tests passed. CSS parser passed; actual Chromium localhost navigation returned ERR_BLOCKED_BY_ADMINISTRATOR. Safari/iPhone and Windows PowerShell not verified. Theme does not add public HTTPS, online PWA push, new business functions or real Zalo automation.
