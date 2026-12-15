# Verification — G11.1 core RC

- Baseline source: G11 Core Source Reference + Installer Hotfix 1 + Flutter Hotfix 2. Prior operator log confirms 13/13 Flutter and APK build on that baseline.
- Local verification on Node 22.16.0: 170 root + 12 G10.3 logic + 4 new G11.1 Calendar logic = 186/186 PASS; 8/8 new installer tests and 9/9 prior G11 installer tests. Installer preview, first apply, second no-op exercised on fresh reference tree. Calendar HTTP test syntax checked; extended runtime assertions not executed here.
- No Docker/PostgreSQL, PowerShell, Dart or Flutter SDK in packaging environment. Full semantic Flutter checks, Android and iOS build, native file and Firebase behavior are pending. Six new Flutter tests supplied. The source reference is not the operator's installed lockfile; use Update.
- Existing backend dependency manifests, migrations, G11 auth/session code and native shells not changed by installer. No real provider action, user data, tokens, or deployment in packaging.
- Native file picker and Firebase are optional candidate source replacements with setup instructions. Not tested against actual platform plugin build.
