# G14C.2 Core RC
Stop Customer Web. Extract ZIP into D:\Projects\zalo-auto-tutor-platform. G14C.1 required; supports original and Glass baseline.

```powershell
node --test scripts/install-g14c2.test.mjs
node scripts/install-g14c2.mjs
node scripts/install-g14c2.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14c2.ps1 -LaunchDemo
```
Open http://127.0.0.1:3083 and use disposable credentials printed in terminal. Docker Desktop required for the demo. Do not share tokens/passwords. No changes to real DB, API, APK or dependencies. Do not run old G14C.1/Glass installer after this update. See docs/G14C2/README.md for limitations.
