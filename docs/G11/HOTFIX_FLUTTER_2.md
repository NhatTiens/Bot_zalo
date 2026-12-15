# G11 Flutter Hotfix 2

Applies after G11 Core and Installer Hotfix 1. Stop Flutter runs, back up the two affected Dart source files and `updates/g11` if locally modified; extract over project root. Both live Dart files and installer payload copies are updated along with SHA256 manifest. No changes to native directories, SDK, dependency constraints, lockfiles, database or backend.

Changes: use DropdownButtonFormField.initialValue (requires SDK supporting it, e.g. Flutter 3.35.7 used in CI); add braces to find screen branch; use bounded pumps for dialog animation in emergency-stop widget test, retaining cancellation and confirmation checks and verifying mock mutation order, body, workspace and version. The infinite progress indicator is expected while waiting for confirmation. No longer waits for settle with the dialog open.

Run from project root:

```powershell
node --test scripts/install-g11.test.mjs
cd apps/mobile
flutter analyze
flutter test test/g11_hub_test.dart
cd ../..
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g11.ps1 -BuildAndroid
```

Node tests and archive consistency can be verified in packaging environment. Flutter SDK is unavailable there; clean analyzer, 13/13 Flutter tests and APK build are acceptance goals, not verified outcomes.
