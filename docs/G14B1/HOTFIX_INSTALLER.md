# G14B.1 Installer Hotfix 1

Requires G14B.1 Core Update already extracted and G14A baseline. Stop running services. Extract this ZIP over the project root. It replaces only scripts/install-g14b1.mjs and scripts/install-g14b1.test.mjs, and adds this note. The billing payload and manifest are unchanged.

The previous installer required the complete Home Dart file to match the reference hash. The earlier G11/G12 installers intentionally preserved local formatting. This hotfix uses narrowly scoped unique source anchors for Home and inserts only the billing import and OWNER-only button in the account branch, preserving existing content and line endings. Partial, duplicate or incompatible anchors fail closed. All other files retain the original checksum checks; the reference payload is still verified, and the exact reference baseline must reproduce the exact reference output. Manifest entries are validated before examining local files.

```powershell
node --test scripts/install-g14b1.test.mjs
node scripts/install-g14b1.mjs
node scripts/install-g14b1.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14b1.ps1 -BuildAndroid
```

Expected installer: 10/10. If an anchor mismatch remains, do not force overwrite. Supply apps/mobile/lib/ui/home.dart (source only; do not send .env or credentials) and the exact error. No changes to database, dependencies, native shells or billing logic are made by the hotfix itself. Original G14B.1 apply still installs its original payload and backs up changed files.

Executed in Linux: installer 10/10 before and after apply, preview, apply and no-op rerun, 170/170 original regression and 88/88 extended tests. Reference Home output byte-identical to original G14B.1. Simulated CRLF and local formatting tested. Actual Windows Home file, PostgreSQL, Flutter and APK not tested here.
