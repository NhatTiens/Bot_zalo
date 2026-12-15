# G8 Mobile Foundation — 0.9.0 RC
Owner reported all G7 checks passed; checklist confirmed, no independent G7 runtime log supplied. Backend contract retained except version metadata. No new table, migration or backend business route. Flutter source is written; no Flutter/Dart/Android SDK, Xcode or Docker here. Native build, plugin behavior, Flutter tests and live HTTP remain acceptance gates.

| ID | Deliverable | State |
|---|---|---|
| G8.1 | Flutter source project, dependency manifest | Written; generate native shells locally |
| G8.2 | Separated UI, API, identity/session | Layered foundation; not complete Clean Architecture |
| G8.3 | Riverpod state | Written |
| G8.4 | JSON API client / no redirects / bounded timeout | Written |
| G8.5 | Secure refresh token storage, access in memory | Written; native plugin not verified |
| G8.6 | Single-flight refresh, no replay of ambiguous refresh | Written; mock tests pending |
| G8.7–10 | Login, register, verify, forgot, reset | Written; dev mail only |
| G8.11 | Workspace switch, pagination, create organization | Written |
| G8.12 | Tutor navigation and read-only classes/students/calendar/forecast | Written |
| G8.13 | Organization navigation | Shell only; G12 functionality pending |
| G8.14–18 | Material 3, light/dark, safe-area, loading/error/empty | Written; device layout not verified |
| G8.19 | GET retry button, single-flight auth, no automatic mutation retries | Written; no offline edits |
| G8.20 | In-memory view state | No persistent offline PII cache; roadmap offline read gate deferred |
| G8.21–22 | Android/iOS shell generation, debug APK / iOS simulator CI | Script written; native directories not generated here |
| G8.23 | Flutter 7 unit + 1 widget test | Written; not run |
| G8.24 | Synthetic native smoke, secure-storage round trip + manual backend flow | Written; not run |
| G8.25 | Acceptance | RC, pending native/runtime evidence |

## Decisions and boundaries
- One Flutter app for both workspace types, native layout (not a PWA), respects accessibility text scale. No pinching/zooming UI by default. Native SafeArea keeps controls away from notch/navigation bars.
- Direct dependencies pinned for initial compatibility: Flutter Riverpod 2.6.1, flutter_secure_storage 9.2.4, http 1.3.0. CI targets Flutter 3.35.7; not claimed to be latest or security-reviewed. Resolve, review dependency audit and commit generated pubspec.lock after verification.
- Access token only memory; refresh token uses OS secure storage scoped to API base; no password/token logs. On restore rotate before loading identity. Clear stored refresh before network rotation; failure or ambiguous response clears session, requiring login. Do not replay old refresh or automatically retry writes. If secure storage itself fails, local cleanup may not succeed: stop and clear app storage/revoke session; verify on devices before release. Logout local first-class, remote revocation may fail when offline (shown to user).
- No credentials forwarded on HTTP redirects; HTTP permitted by Dart client only in debug for 127.0.0.1, localhost, Android emulator host 10.0.2.2. Debug native manifest permits cleartext; release manifest denies it. Do not enter actual credentials in development. No insecure TLS override, no broad iOS ATS exception. Backend stays loopback-only.
- Workspace selected from authorized server response; X-Workspace-Id is not authorization by itself; server G3–G7 still enforces role/tenant. Switching workspace destroys view state; no disk cache of student, calendar or finance data. Organization screens do not call personal routes.
- Finance shows only actual backend forecast fields, not a cash dashboard. Calendar currently displays event kind/time/attendance (not resolved class name). Data mutations for tutor classes, schedules, finance, CV, push, subscription and bots are deferred to corresponding phases. No actual Zalo actions.
- Native project is generated in a temporary directory by local Flutter then copied into this source tree; script never overwrites existing platform folders. Bundle identifiers provisional (com.zaloautotutor.dev.zalo_auto_tutor or template variant); verify before signing. No signing keys, APK or IPA provided.
- Existing privacy deletion, legacy migration and production recovery limitations in G7 still apply.

References: https://docs.flutter.dev/reference/create-new-app ; https://docs.flutter.dev/platform-integration/android/setup ; https://docs.flutter.dev/platform-integration/ios/setup ; https://developer.android.com/studio/run/emulator-networking-address ; https://pub.dev/packages/flutter_secure_storage/versions/9.2.4 ; https://pub.dev/packages/flutter_riverpod/versions/2.6.1 .
