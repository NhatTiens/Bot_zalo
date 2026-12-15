# G12 verification

Executed locally using Node 22.16.0: historical 170 + integration logic 12 + calendar metadata 4 + G12 rules/static 9 = 195 pass. Installer tests 5 pass. Strict TypeScript check of G12 pure rules/imports passed. Old 10 SQL migrations and root/API/mobile dependency manifests byte-identical. ZIP integrity and actual baseline install/repeat checked before delivery.

Not executed: Prisma generate/validate, full NestJS semantic typecheck/build, PostgreSQL migration and HTTP suites, Flutter analyze/test/build, device integration. Docker/Postgres/Flutter and installed API dependencies unavailable in this environment. G12 adds a new HTTP suite and three Dart tests (expected 12 and 22 total). User should run test-g12.ps1 -BuildAndroid. Do not interpret static SQL checks as RLS runtime verification.
