# G8 Runbook (Windows / Android first)

## 1. Requirements
Node 22.x, Flutter stable compatible with Dart >=3.8 (CI reference Flutter 3.35.7), Android Studio SDK + emulator, Docker Desktop for backend test, internet for dependency downloads. Install Flutter from https://docs.flutter.dev/install, Android setup https://docs.flutter.dev/platform-integration/android/setup. Run `flutter doctor -v`, fix Android toolchain and accept licenses (`flutter doctor --android-licenses`). Windows can build Android; iOS requires macOS/Xcode. Do not enable public API access or use actual Zalo credentials.

## 2. Automated checks from project root
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g8.ps1 -BuildAndroid
```
Optional `-BackendRegression` reruns G7 HTTP suite on isolated port 55440 (recovery separate). Script installs root deps, runs 130 Node tests, creates native shells using Flutter, resolves pub dependencies, analyzes Dart, executes 8 Flutter unit/widget tests and builds debug APK if requested. Generated APK path `apps/mobile/build/app/outputs/flutter-apk/app-debug.apk`. Verify the actual output, do not mark PASS just because the files exist. If native generation fails, inspect template output and resolve manually; script refuses overwrite. Commit reviewed pubspec.lock/native folders after first successful build; do not commit signing secrets/local.properties/build outputs.

## 3. Start synthetic backend (terminal A)
Start Docker Desktop first. New isolated Docker volume and tutor_test on port 55441; API loopback 3000. No changes to existing G7 DB or .env.
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-mobile-dev.ps1
```
If port occupied choose `-DbPort 55442 -ApiPort 3008`; change Android API_BASE_URL correspondingly. Check `http://127.0.0.1:3000/health/ready` => status ok. Keep terminal A open. Ctrl+C ends synthetic server; script attempts to remove only its own test project. If interrupted and cleanup fails, inspect project name and remove only that synthetic environment.

## 4. Run on Android emulator (terminal B)
Launch emulator in Android Studio Device Manager, then:
```powershell
cd apps/mobile
flutter devices
flutter run -d emulator-5554 --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1/
```
Use actual device ID from `flutter devices`. This address reaches the host loopback from the standard Android emulator. Do not run with physical-device LAN HTTP or open firewall. API_BASE_URL is non-secret; no real user data in dev.

## 5. Live smoke (manual, synthetic only)
1. Register `g8-mobile-test@example.invalid` with a made-up password (12–128 characters), verify using dev mail (not a real email). If repeated choose a fresh synthetic email.
2. In another terminal at root, locate latest matching mail without dumping all credentials:
```powershell
Get-ChildItem apps/api/data/dev-mail/*.json | Sort-Object LastWriteTime -Descending | ForEach-Object { Get-Content $_.FullName -Raw | ConvertFrom-Json } | Where-Object { $_.to -eq 'g8-mobile-test@example.invalid' -and $_.kind -eq 'VERIFY' } | Select-Object -First 1 -ExpandProperty token
```
Paste locally in app verification form, enter chosen synthetic password, login. Do not share token/log. RESET token similarly filter `kind` RESET. Test manual: correct/incorrect login, personal workspace, empty lists, pull-to-refresh, create organization, switch back, light/dark, rotate emulator screen, background and reopen app (refresh), logout, reopen and ensure no session. Stop server and verify error/retry; if token refresh result ambiguous, login again after recovery. No actual tutor CRUD forms yet. Optional use prior G4–G7 APIs to seed synthetic classes and see them here. Synthetic data only; don't export any old database into this environment.

## 6. Native smoke (mock HTTP, actual emulator)
```powershell
cd apps/mobile
flutter test integration_test/app_test.dart -d emulator-5554 --dart-define=API_BASE_URL=https://example.invalid/api/v1/
```
The navigation test uses mock HTTP and MemoryStore; the additional secure-storage test uses the real plugin with an isolated synthetic key. Neither connects to the backend. Live smoke in step 5 verifies actual login, networking and session restoration in development.

## 7. iPhone / iOS
On macOS: install Xcode and Flutter, run `node scripts/init-mobile.mjs` if shells not generated; `cd apps/mobile`; `flutter pub get`; `flutter build ios --simulator --debug --no-codesign --dart-define=API_BASE_URL=https://example.invalid/api/v1/`; run native mock integration test against a simulator from `flutter devices`. Actual iPhone requires signing and a reachable trusted HTTPS staging backend (not available in G8; existing API stays loopback). No IPA or real iPhone runtime verification on Windows. Do not add ATS bypass or expose development backend to Internet. Keychain persistence and logout/revocation must be checked on physical device before release.

## 8. Gates
- 130/130 Node test locally already passed; rerun on Windows.
- Flutter analyze, 8/8 unit/widget, APK debug build, native mock smoke.
- Real Android emulator synthetic backend smoke including token rotation, workspace isolation, UI data/error state, logout.
- iOS simulator build and native smoke on macOS; physical iPhone sign/connect only after approved HTTPS staging. Record separate status; Android PASS is not iOS PASS.
- No persistent offline cache; confirm deferral or implement later, no production-ready claim. CI mobile workflow unexecuted; dependency audit and lockfile pending.
