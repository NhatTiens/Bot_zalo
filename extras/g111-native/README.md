# G11.1 native options — install only after Core PASS

Core has no new package dependencies. This folder contains optional Dart source, not active in `lib/`. The file and Firebase options can be enabled separately; do not overwrite the established Android/iOS shells. Commit or back up pubspec, pubspec.lock, native config and the relevant stub Dart files first. These options are source candidates, not compiled in the packaging environment. Never paste service-account keys, Zalo secrets or APNs keys into chat or Git.

## A. Native file picker (Android/iOS)

From repository root, back up `apps/mobile/pubspec.yaml`, `apps/mobile/pubspec.lock` and `apps/mobile/lib/ui/g111_files.dart` outside the project. Then:

```powershell
cd apps/mobile
flutter pub add file_picker:10.3.10
cd ../..
Copy-Item .\extras\g111-native\g111_files.dart .\apps\mobile\lib\ui\g111_files.dart -Force
cd apps/mobile
flutter analyze
flutter test
flutter build apk --debug --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1/
```

The candidate uses the Android/iOS system save dialog and byte-based saveFile; see https://pub.dev/packages/file_picker/versions/10.3.10. If dependency resolution or native compilation fails, do not force upgrades. Restore backed-up pubspec/lock/stub, `flutter pub get`, then retest. No broad storage permission requested. The user chooses a destination; export may contain sensitive financial/student information even without contacts. Some file-picker versions cache a selected local copy; protect the phone and remove unwanted export copies. The app does not upload files to third parties.

Test JSON save, XLSX save (open file in spreadsheet reader), cancellation (no success reported), selecting a valid starter file and rejecting full export or oversized import. UI core still supports clipboard/paste without this option.

## B. Firebase push (Android/iOS)

Use your own Firebase project, real app package/bundle IDs, and the official guide https://firebase.google.com/docs/cloud-messaging/flutter/get-started. Install compatible packages with `flutter pub add firebase_core firebase_messaging`; run FlutterFire CLI `flutterfire configure` inside `apps/mobile` to generate `lib/firebase_options.dart` for your Android/iOS app. Do not use `flutter pub upgrade --major-versions`. Firebase service account stays on server; APNs authentication key uploaded to Firebase Console, not committed. On iOS enable Push Notifications and Background Modes/Remote notifications, and sign in Xcode on macOS. On Android use Google Play Services and notification permission (Android 13+). For opt-in, disable FCM auto-init and Analytics auto-collection in native manifest/plist before first build as described in Firebase's guide; don't grant permissions by default. Use backend HTTPS and configure G10.3 provider as in docs/G10.1-3.

Back up `apps/mobile/lib/ui/g111_push_host.dart` and `apps/mobile/lib/ui/g11_push_entry.dart` outside the project. After native setup and packages, from repo root:

```powershell
Copy-Item .\extras\g111-native\g111_push_host.dart .\apps\mobile\lib\ui\g111_push_host.dart -Force
Copy-Item .\extras\g111-native\g11_push_entry.dart .\apps\mobile\lib\ui\g11_push_entry.dart -Force
cd apps/mobile
flutter analyze
flutter test
```

The optional host is mounted for the signed-in generation; no code-level Firebase initialization before consent. Register explicitly from Gia sư nâng cao → Thông báo thiết bị (or Điều khiển → Kết nối & thiết bị). Once enrolled, it keeps token-refresh and generic foreground notification listeners active while navigating tabs, scoped to same generation and selected personal Workspace. Changes of account/Workspace detach listeners, no automatic token registration for a new account. If refresh arrives during a busy operation, or network fails, register again. After app restart, re-register to sync current token; native/background notifications may still arrive using existing registration. No deep link to a specific class. Tap notification opens app normally; view inbox manually. One device per Workspace, new registration replaces old. Revoke before logout or account switch; if logout is offline, disable OS notifications if necessary (backend cannot immediately revoke offline). Generic lock-screen messages only. No VPN required for provider delivery if Internet works; API viewing needs reachable HTTPS.

Real device tests: permission denied, enable, foreground/background/locked phone, token rotation, revoke, logout, switching Workspace, Android and iPhone with VPN off. FCM accepted does not prove delivery; verify on device. Windows cannot build signed iOS binary. Restore optional source/deps if native setup fails. Core acceptance does not imply live push acceptance.
