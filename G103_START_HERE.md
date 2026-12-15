# G10.1–G10.3 candidate update for G10 + Security A3

Extract this ZIP into the root of `D:\Projects\zalo-auto-tutor-platform`. It contains staging files, not direct replacements of the existing source. Stop any API/worker processes and start Docker Desktop. Ensure Node.js >=22.13, network access to npm and free space on D. Back up your source and dev data before proceeding. Do not share secrets.

```powershell
cd D:\Projects\zalo-auto-tutor-platform
node --test scripts/prepare-g103.test.mjs
node scripts/prepare-g103.mjs --apply
```

The script uses the actual Phase A lockfile, creates a candidate under `D:\DevCache\G103-Candidate-*`, checks the patch/base hashes, regenerates dependencies in a separate resolver, audits ALL and runtime, then runs the G10.1-3 synthetic suite. Only if both audits = 0 and the entire runtime suite passes does it apply the modified files and new lockfile. Without `--apply`, it is preview only. If a local edit or unexpected dependency is detected, it stops rather than overwriting. It leaves candidate and reports for diagnosis. The test database is fresh and isolated; the existing database is not migrated. At application time the backup directory is printed. It contains originals for changed files and the original API lockfile; `new-files.json` lists added files. In case rollback is needed before applying any real DB migration, restore originals from backup and remove only listed added files. Do not roll back source against a migrated database without a tested data recovery plan.

After success:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g103.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-g10.ps1
```

Expected (not yet verified on real registry/DB): 170 original Node tests + 12 integration logic tests + 11 HTTP/PostgreSQL suites, zero audit findings. The 3 installer tests are separate. Phase A remains the working baseline until these gates pass. No Flutter/native config is overwritten. The candidate adds one migration (10 total, 29 models). See `docs/G10.1-3/README.md` and `extras/g103-mobile/README.md` after apply, or read them under `updates/g103/files/` before apply. Live Zalo/FCM/APNs, actual Windows backend build and Android/iOS native build have not been tested by the author.
