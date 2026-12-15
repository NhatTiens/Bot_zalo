# G13B.2 – Global Worker Gate & Operations RC

Vietnamese quickstart: Stop the old Admin demo (Ctrl+C), API and both Worker processes. Extract to `D:\Projects\zalo-auto-tutor-platform`.

```powershell
node --test scripts/install-g13b2.test.mjs
node scripts/install-g13b2.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13b2.ps1
```

If all local checks pass, open the synthetic demo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13b2.ps1 -SkipBackend -LaunchDemo
```

http://127.0.0.1:3081. Use locally printed test token; never share. Only Super can change the global gate. Unlock allows previously enabled policies to resume. A 409 means the state did not change or the request was stale/busy; check status/history before retry. No guarantee of network cancellation. No live database migration or provider enable by the installer/tests. See `docs/G13B2/README.md` after installation.
