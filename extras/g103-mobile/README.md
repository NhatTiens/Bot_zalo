# Mobile push opt-in (pilot; requires FlutterFire configuration)
Do not copy this Dart file into lib until Firebase packages/options exist. No native files or pubspec are overwritten by the G10.1-3 update.

1. In Firebase Console, create the Android and iOS apps matching the real package/bundle IDs from your generated native shells. Enable FCM; upload APNs auth key in Firebase console for iOS. Use your own developer account and signed physical device. Never upload the service account JSON or APNs key to this chat or commit them.
2. In `apps/mobile`: `flutter pub add firebase_core firebase_messaging`; install FlutterFire CLI per official instructions and run `flutterfire configure` for Android/iOS. The generated `lib/firebase_options.dart` is required. Follow Android 13+ notification permission and iOS Push Notifications/Remote notifications capabilities instructions. Do not bypass ATS or disable TLS.
3. Copy `extras/g103-mobile/push_panel.dart` to `apps/mobile/lib/ui/push_panel.dart` and add `import 'push_panel.dart';` to `home.dart`.
4. In the personal account tab, within the ListView children where `s` and non-null `w` are already defined, add:
```dart
if (w.personal) OutlinedButton(
  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
    builder: (_) => PushPanel(session: s, workspace: w.id),
  )),
  child: const Text('Thông báo nhận lớp'),
),
```
5. Run `dart format lib/ui/push_panel.dart lib/ui/home.dart`, `flutter analyze`, `flutter test`, then build/run Android debug or iOS signed build. Android background notifications and iOS APNs require physical test and valid provider config. On iOS, Windows cannot build/sign the iOS app.
6. In the app, open the push panel, explicitly consent and register. Use the panel's revoke control before logging out or changing user on a shared phone. The backend checks the session family on new deliveries; successful remote logout revokes the family. If offline logout cannot revoke the family, generic notifications already dispatched can still arrive; disable OS notification permission if necessary. Registration is a one-device-per-workspace pilot; registering a new device replaces the old one. Token refresh is handled while panel is open; reopen/register after token refresh while away. Full app-wide refresh, foreground routing and deep links belong to G11.

Official setup: https://firebase.google.com/docs/cloud-messaging/flutter/get-started
