# G14B.2 Billing Admin & Signed Settlement Lab
Extract to the G14B1 project root (both hotfixes already installed). Run:

```powershell
node --test scripts/install-g14b2.test.mjs
node scripts/install-g14b2.mjs
node scripts/install-g14b2.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14b2.ps1
```
Use `-LaunchDemo` to view synthetic admin on http://127.0.0.1:3082 after tests. Full suite also reruns Flutter analyze and tests; optionally `-BuildAndroid`. See `docs/G14B2/README.md` after install. No existing source files overwritten. No production payment; coupons and quotas remain open. New database provision is opt-in on disposable tutor_test only.
