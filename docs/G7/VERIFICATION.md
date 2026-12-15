# Verification G7 v0.8.0 RC
Executed in packaging environment on Node v22.16.0:
- G6.1 source SHA-256 verified; prior G6.1 checklist marked by owner, not runtime log independently verified here.
- npm ci --offline --ignore-scripts (root), npm test: 124 tests, 124 pass, 0 fail. 108 previous cases plus 16 G7 cases (starter schema/dedup/link validation, money/date validation, digest/replay rules, exact BigInt, export caps, workbook, crypto roundtrip/tamper/malformed checks, static safety, legacy V6 inventory/semantics).
- TypeScript strict + noUncheckedIndexedAccess on data rules/XLSX and transitive pure modules: PASS. Syntax transpile of 27 API TypeScript files: PASS; not full NestJS typecheck.
- Actual synthetic OOXML workbook generated and opened by openpyxl; ZIP CRC check, Vietnamese string, literal formula-looking string and exact large monetary string: PASS. Microsoft Excel UI not tested.
- JS syntax checks for backup/legacy scripts and HTTP suite: PASS.
- YAML parse Compose and CI: PASS.
- 29 G1 design / previous migration / Prisma schema files compared byte-for-byte to G6.1 zip: PASS. No new database model/migration.
- Full NestJS/Prisma dependencies unavailable; npm registry DNS resolution failed, Docker/PostgreSQL not installed in packaging environment. Full backend build, Prisma, 7 HTTP integration suites, PowerShell scripts and actual pg_dump/pg_restore recovery remain unverified here. Local crypto test uses synthetic PGDMP-like bytes, not an actual PostgreSQL archive. Run both Windows scripts as described.
- Security audit, production recovery, retention, irreversible privacy deletion/tombstones and full legacy history import not completed. Do not deploy or treat RC as production.
