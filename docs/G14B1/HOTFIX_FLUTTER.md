# G14B.1 Flutter Hotfix 1

Requires G14B.1 already installed with Installer Hotfix 1. Stop the mobile app and back up the three existing files listed below if locally edited. Extract to the project root and overwrite only these files.

- apps/mobile/lib/ui/billing_panel.dart
- updates/g14b1/files/apps/mobile/lib/ui/billing_panel.dart
- updates/g14b1/manifest.json

Fix: remove one extra closing parenthesis in the orders ListView collection-for Card; lay out the widget over multiple lines. No business logic, dependencies, database or native files changed. The manifest hash is updated for the corrected Dart payload only.

Checks performed in packaging environment: 10/10 installer tests; 170/170 root regression tests; 88/88 extended tests; installer rerun no-op. Flutter SDK unavailable, so analyzer, Flutter tests and APK build are not verified here.

After extraction, run from project root:

```
node --test scripts/install-g14b1.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14b1.ps1 -SkipBackend -BuildAndroid
```

Use the full script without -SkipBackend if prior backend checks have not passed. Do not rerun installer --apply or update dependencies for this hotfix.
