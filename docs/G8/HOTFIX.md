# G8 hotfix (baseline 0.9.0)
- Scope read contract test accepts whitespace around Dart named arguments and checks all three GET call sites, including the class/student switch. Removing workspace scope still fails the test.
- Restore five omitted source files in apps/api/src/data from the checksum-verified G7 archive, byte-for-byte. No schema, migration, or business logic change.
- Local Node regression: 130/130 PASS after restoration. Whitespace simulation: 6/6 G8 contract tests PASS; missing scope simulation fails as intended.
- Flutter SDK unavailable in packaging environment. Flutter analyze, unit/widget tests, APK, live API and iOS still require runtime validation.
