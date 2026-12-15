# G11 — Tutor Mobile App Core RC

Baseline: G10.1–G10.3 after audit and 11 backend integration suites passed (reported by user). This is a mobile source update, not a new backend release. The existing API package, Prisma dependencies/lockfiles, 10 migrations, Flutter package versions and native Gradle/iOS files remain unchanged.

## Install (Windows, PowerShell)

1. Stop any running Flutter app / hot reload. Make a source backup. Extract the update ZIP at `D:\Projects\zalo-auto-tutor-platform`. The ZIP adds installer, manifest, payload and docs; it does not directly overwrite the existing Dart source.
2. `cd D:\Projects\zalo-auto-tutor-platform`
3. `node --test scripts/install-g11.test.mjs`
4. `node scripts/install-g11.mjs` (preview only)
5. `node scripts/install-g11.mjs --apply`
6. `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g11.ps1 -BuildAndroid`

Installer patches three existing Dart files using unique source anchors, installs three new Dart files, validates payload hashes and saves originals outside project under `D:\Projects\G11-backups\g11-*`. It refuses incompatible anchors or conflicting payload files. Apply is synchronous, attempts rollback on write failure, and does not modify `.env`, API source, npm lockfiles, pubspec, Android/iOS shells or databases. If source was extensively reformatted/changed and anchors fail, send the three affected source files (not tokens). Do not delete local Dart/native files to force an install. A second unchanged application is a no-op. After intentionally editing/formatting new G11 Dart files, the installer may refuse to overwrite them; do not rerun unnecessarily. To undo, restore the three original files from backup and remove only new files recorded as `old:false` in backup manifest. Review local changes first.

## Use

Personal workspace retains four G8 tabs plus **Điều khiển**. Open it for dashboard, Bot configuration, manual simulation, filtered history, applications, inbox, queue, students, classes, schedules, busy periods, attendance, ledger/invoices, integration status. Organization workspaces retain G8 placeholder (G12).

* Matching: set exact group/sender identifiers, roles, subjects, grade, modes, areas, rates, fee cap and gap. Empty groups deny every source. Set bot enabled separately from worker enabled. Worker enabled indicates permission to process, not proof the VPS process is alive. Heartbeat is server timestamp.
* Paste authorized synthetic class messages. Evaluate locally on server and show real response. Draft is copy-only. Confirm the registration only after manually sending the registration and agreeing to terms. Backend recalculates schedule on submit; immediately check returned application terms and cancel if not the agreed slots. Ambiguous fees and unsupported monthly/bundle terms cannot create applications.
* Create student alias before assigning a waiting application. Assign only after actual manual confirmation and specify start date and agreed fee basis. The backend creates official class/calendar transactionally. Fee paid is separate from assignment. Do not count an expense twice; the application fee button links the finance ledger expense. No actual transfers.
* For manually created classes, add a dated weekly rule immediately (ISO weekday 1=T2, 7=CN; one `1 19:30-21:00` line per slot). Changes append a new rule, not overwrite history. Missing schedule may block matching. Busy dates use exclusive end. Attendance is available for 7 days before today through 7 days ahead (exclusive end); server enforces timing and version. New makeup scheduling and package billing UI not included.
* Finance dashboard shows forecast, distinct from actual cash ledger and summary. Receipts here are unallocated credits; invoice issuance and read-only invoice balances are supported. Allocation, refunds, reversals, discounts, packages and closing month still require existing backend APIs. Fee payment not automatically inferred from a receipt. No automatic retry of writes. For endpoints requiring an idempotency key, same body within same open Hub retains key after ambiguous failures; in-memory only, lost when leaving Hub/app or logout. Reconcile ledger before repeating a payment after an interruption. Stale versions require refresh and review, never automatic overwrite.
* Inbox loads saved notifications; swipe down or refresh. No timer or actual background push by default. See `extras/g11-firebase/README.md` for separate opt-in configuration using G10.3 panel. It does not implement app-wide token refresh or deep links yet. Never upload secrets. Zalo personal groups and automatic sends are not implemented.

## Testing

Node: 170 original regression + 12 G10.1–3 integration logic + 6 installer/static checks run successfully on a reconstructed source tree. 5 new Flutter tests are supplied (schedule helpers, eligibility, API headers, encoded attendance path, dashboard/confirmation). Flutter SDK, emulator, Docker and PowerShell unavailable here. They must run on Windows/macOS. Existing G10.3 backend passed by user report; not rerun HTTP/PG here. Optional `-BackendRegression` runs the synthetic backend tests again. No Flutter APK or iOS IPA was created here.

## Real API smoke (synthetic accounts only)

Terminal A at project root (Docker Desktop running):
`powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g11-mobile-dev.ps1`

Starts isolated test DB on 55441, loopback API 3000, providers disabled. Do not use real data. Ctrl+C stops API and removes only that synthetic project/volume. If port occupied, set `-ApiPort 3008` and `-DbPort 55450`, use matching API port in Flutter.

Terminal B: `cd apps/mobile`; `flutter devices`; `flutter run -d <actual-emulator-id> --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1/`.

Register a new synthetic email and verify using local dev mail per docs/G8/RUNBOOK.md. Never upload verification tokens. Verify personal workspace, then use Điều khiển. Suggested smoke:
1. Dashboard and all lists load/empty states, pull-to-refresh, dark theme, narrow viewport.
2. Add synthetic student, create class, add weekly rule, confirm schedule visible. Add busy range. Verify rule conflict rejected; change schedule only prospectively.
3. Enable Bot and allow group `synthetic-g`, sender `synthetic-s`, select matching roles/grades/modes/fees. Paste `examples/G9/message.txt` in simulation; choose date/slot not blocked. Confirm draft is copy-only, no network send. For test-only manual registration, verify WAITING hold, cancel or renew, assign using synthetic student and correct date/basis, verify class and forecast created only after ASSIGNED. Confirm actual synthetic fee paid once.
4. Use attendance screen and finance ledger with past synthetic lesson/payment data; verify real ledger totals and invoice balances. Do not create real payments.
5. Worker queue requires actual G10 runner attached to the same test DB and owner/workspace; the dev script starts API only. See docs/G10/RUNBOOK.md for runner config and docs/G10.1-3 for provider gates. If runner is not running, new job stays PENDING. Do not use a worker configured for another DB. Check Stop/Resume, account/workspace switch, logout and network errors.
6. iPhone: signed app with valid reachable HTTPS API; Windows cannot build/sign native iOS. No TLS bypass. Configure Firebase/APNs separately and test on physical devices including VPN-off and background. Full production deployment remains closed.

## Scope remaining (G11.1)
Full CRUD/profile/guardian contact management, calendar makeup creation and monthly view, allocations/refunds/discounts/package/close month UI, export/import/share UI, app-wide FCM token rotation/background/deep-link routing, usability and physical device verification. G12 organization recruitment comes after G11 acceptance or explicit decision to defer these items. Full reference ZIP is not a replacement for the local verified installation: actual machine-generated backend lockfile, Flutter lockfile, Android/iOS native files are not available here.
