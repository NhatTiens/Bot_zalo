# G11 Installer Hotfix 1

For G11 Core Update already extracted. Replaces only scripts/install-g11.mjs and scripts/install-g11.test.mjs. No Dart source, payload, database or dependency changes in this ZIP.

Fix: permit whitespace/newlines after the opening bracket of the existing personal navigation labels/icons lists and inside List.generate before its original count; tolerate whitespace before TutorData opening parenthesis. Still require exactly one anchor and the exact original labels/icons. Keep payload SHA256, conflict checks and backup behavior unchanged.

Run from project root:

```powershell
node --test scripts/install-g11.test.mjs
node scripts/install-g11.mjs
node scripts/install-g11.mjs --apply
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g11.ps1 -BuildAndroid
```

Expected installer tests 9/9; preview 6 Dart paths on an unpatched baseline. Do not run apply if tests/preview fail. If anchors still fail, provide apps/mobile/lib/ui/home.dart (source only; no secrets). Do not overwrite local Flutter source with the reference ZIP.

Verification: Node 22.16.0, original pre-G11 source recovered from installer backup; 9/9 tests on compact source, 9/9 on simulated multiline CRLF Home, apply success, reapply no-op, post-apply 9/9. 170+12 regression tests passed. Actual Windows source and Flutter SDK not available, so Dart analyze, APK and real device runtime still need local verification.
