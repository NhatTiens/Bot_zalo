# G14B.1 update
Requires G14A PASS. See `docs/G14B1/README.md` after install.

```powershell
node --test scripts/install-g14b1.test.mjs
node scripts/install-g14b1.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14b1.ps1 -BuildAndroid
```

Synthetic billing only. No actual money or payment credentials. Do not overwrite verified lockfiles. Stop running services before applying. Do not use migrator credentials on public servers.
