# G12 Flutter Hotfix 1

For installed G12 Core: extract over project root. Fixes avoid_relative_lib_imports in g12_org_test.dart by using the package name declared in pubspec.yaml. Updates installer payload and manifest SHA256 together. No production Dart code, dependency, migration or backend changes.

Run from project root:

```powershell
node --test scripts/install-g12.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g12.ps1 -SkipBackend -BuildAndroid
```

Use SkipBackend only if the earlier full G12 Backend suite passed; otherwise omit that switch. Do not reapply installer. Flutter analyze/test/build not available in packaging environment.
