# G10.1-S phase A — candidate dependency hotfix

Baseline: G10 v0.11.0. Only dependency manifest and lockfile may be updated by the script; no schema, migration, Flutter, .env or live database changes. Stop backend/worker before use. Requires Node 22, npm, Windows PowerShell, network to trusted npm registry, and the existing tested API lockfile. The release ZIP did not include that backend lockfile because it is generated on the user's machine.

The two supplied audits have 13 affected package entries, 24 direct advisory objects. Nine entries trace to NestJS/Swagger, four to Prisma. Pinned candidate: common/core/platform-express 11.2.12, swagger 11.4.8. Prisma CLI/client remain 6.19.0. The script does not claim to eliminate Prisma issues. The residual allowlist contains only the three existing Prisma advisory IDs; no new advisory or non-Prisma vulnerable package may pass. All and runtime reports are generated separately. If resolution, peer dependencies or audit fail, source manifest and lock remain unchanged and reports remain in the staging directory.

Run from project root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\security-g101.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g10.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-g10.ps1
```

Optional `-PreviewOnly` resolves and audits a candidate without applying it. The apply script does not install actual dependencies: test-g10 runs npm ci and checks the entire synthetic database integration suite. Do not run old backend/worker until tests pass. Audit may still exit 1 for remaining Prisma findings: report it, do not hide it. Do not expose development service to internet.

Rollback: use the exact `reports/security-g101-<id>/original` path printed by script. Stop backend/worker, copy both original files back to apps/api, run `npm --prefix apps/api ci`, `npm --prefix apps/api run generate`, `npm run backend:build`. Run test-g10 again. Do not remove database volumes. Never apply `npm audit fix --force`.

Phase B (not included): evaluate Prisma 7 migration with ESM, adapter-pg, datasource config, pool behavior, separate migrator credentials, RLS, worker and recovery tests. Do not upgrade major automatically or force incompatible deepmerge-ts override. Need final audit and all runtime tests before release. The original G10 Dockerfile installs dev dependencies too; production packaging must explicitly separate migration tooling from runtime and re-audit the actual image.

Verification in authoring environment: Node gate unit tests and existing G10 regression suite can run; no network access to npm registry, no PowerShell or Docker. Actual candidate lock resolution and integration must occur on the user's machine. This is a staged patch, not a verified patched dependency tree.

## A2 staging fix
The Windows log showed npm inserting `zalo-auto-tutor-platform: file:../../..` into the candidate manifest. A2 enters the candidate directory with Push-Location, checks npm prefix, resolves and audits from that directory without a --prefix override, and rejects local links in the lock. No weakening of the existing manifest/audit gates. The failed A run stopped before copying candidate files; retain the original backup and rerun A2. Actual Windows npm resolution is still unverified.

## A3: isolated candidate and validated lock seed
The A2 Windows log rejected `../..` in the candidate lock. That path may have existed in the original API lock or been created by nested npm resolution; the log alone does not establish its origin. A3 stages under `D:\DevCache\G101-Security\<id>` for a project on D:, checks real paths, and copies the original lock only if its package tree and root manifest are valid and free of local links. Otherwise it resolves a fresh lock from the unchanged manifest plus the four pinned NestJS updates. Fresh resolution may change transitive dependencies; the same audit and direct-version gates apply. Original files stay in `reports/security-g101-<id>/original`. Candidate files remain outside the project on failure; successful candidates are also copied into the report directory. No existing cache or database deletion.
Run `node --test scripts/security-g101-check.test.mjs` then the standard PowerShell hotfix. Actual npm registry resolution and Windows execution remain unverified in the authoring environment.
