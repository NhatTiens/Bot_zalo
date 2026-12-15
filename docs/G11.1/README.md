# G11.1 Tutor Mobile App Completion — release candidate

Base: G11 Core + Installer Hotfix 1 + Flutter Hotfix 2; Backend G10.1–G10.3 previously tested by the operator. Do not replace the local Prisma/Nest lockfile or native Flutter shells with the reference source. No new migration, no new backend dependency, no new core Flutter dependency.

## Install (Windows PowerShell)

From `D:\Projects\zalo-auto-tutor-platform`, stop API/Worker/Flutter before applying. Extract the G11.1 Update ZIP into the repository root. It contains a staged payload, not an immediate replacement of existing Dart files.

```powershell
node --test scripts/install-g111.test.mjs
node scripts/install-g111.mjs
node scripts/install-g111.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g111.ps1 -BuildAndroid
```

The installer checks payload SHA256 and exact source anchors, preserves local edits outside anchors, backs up all changed originals in sibling `G111-backups/g111-*`, refuses conflicting new files, and is idempotent on the core version. Do not run the old G11 installer after G11.1. Do not reapply the G11.1 core installer after optional native source replacement. If local formatting alters an anchor, stop and send the exact error rather than overriding files.

The test script runs the new Node tests, the G10.3 full synthetic PostgreSQL suite (port 55450; fresh independent Docker volume), Flutter analyzer and tests, and optional Android APK build. Run with `-DbPort 55451` if the port is occupied. `-SkipBackend` is only for quick Flutter iteration; does not qualify as full acceptance. No existing database migrated. APK: `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`.

## New UI

Open the personal Workspace → Điều khiển → Gia sư nâng cao. It includes:

- Profile: subjects, grade levels, qualifications, teaching modes, areas, experience, gap, explicit include-makeups matching preference; use optimistic version, preserve VN timezone. Profile is independent of Bot filters. Default makeup matching preference is unchanged.
- Calendar: day/week/month date navigation, date grid with event count and missing-schedule indicator, physical event list, mark attendance, create makeup from original free absence, cancel future planned makeup. The two new optional fields `exceptionId`, `hasMakeup` on original lessons are generated from already scoped Calendar records. No change to matching algorithm, reservation rules or database. Makeup requests use the current exception version and a stable in-memory operation key.
- Monthly forecast, actual cash (receipts/refunds/expenses/net), current outstanding, and immutable closed-month snapshot. Package forecast may be excluded; do not assume complete if backend says otherwise.
- Create classes with PACKAGE policy from original G11 Classes screen. In Gia sư nâng cao → Học phí theo gói choose class, create/extend/cancel package, consume a confirmed lesson using original date/time even for makeup, see usage history. Package creation creates invoice only, not receipt. No auto-refund on cancellation.
- Finance: choose class and invoice month; read receipts, invoice balances and credits from backend; allocate available credit, refund from credit or selected invoice, discount/surcharge, inspect allocations, reverse permitted entries with reason. No payment transfers; only book entries. All writes require explicit submit/confirmation and server checks. Idempotency keys for applicable mutations are retained in memory on uncertain response; after app restart, inspect records before retrying. Backend rejects over-allocation and invalid state transitions.
- Data: reauthenticate using existing password; core exports JSON by explicit clipboard consent (not automatic; clear clipboard after use), and accepts pasted starter JSON only. Preview counts, check `canApply`, confirm exact digest, reauthenticate, apply. 60,000-byte and 100-row UI limit, backend still validates. Full export is not a restore format; G7 operator backup/restore remains separate. No guardian contacts exported. No automatic deletion, no overwrite of nonempty Workspace.
- Native option (separate): save JSON/XLSX with system picker, select starter JSON; Firebase app-wide coordinator and registration panel. See `extras/g111-native/README.md`. No real provider is enabled by this core update.

## API notes

Only backend code change: additive event metadata in `calendar/rules.ts`; HTTP test extended to verify. G5 returns original absence ID and whether makeup exists to authorized personal Workspace. Core `Api.send` accepts XLSX MIME and ZIP header only for POST `data/export` with `format:'xlsx'`; uses existing auth/redirect/timeout/8 MiB guard; no arbitrary binary response. The backend response is not decompressed by mobile. Core retains existing credentials handling.

## Acceptance

1. 8/8 installer tests; 4/4 G11.1 Calendar logic tests; 170/170 old root +12/12 integration logic; 11/11 actual HTTP/PostgreSQL (including new assertion inside G5).
2. Flutter analyze, 19 Flutter tests (13 existing + 6 new), debug APK. `--no-fatal-infos` only allows informational lints; review any output. No claims of Flutter pass until local execution.
3. In separate synthetic environment, create class, schedule, mark free absence, create makeup and cancel; ensure original absence is preserved; makeups not included in matching unless opted in. Exercise package and finance adjustments; verify ledger totals and version conflicts. Import starter only on fresh Workspace, preview twice; export and verify no guardianContact.
4. Native file and push provider checks are separate. iPhone requires macOS/Xcode/signing, real Firebase project and APNs config. Real Zalo personal groups, live push, VPS production and commercial release remain unverified.

## Rollback

Stop API/Worker/mobile. Restore only originals listed in the installer backup manifest; remove only files explicitly marked `old:false` if reverting this update (after inspecting local edits). Do not remove Docker volumes or existing data. No migration rollback needed because schema unchanged. Rebuild API and mobile after rollback. Keep backups until runtime acceptance.
