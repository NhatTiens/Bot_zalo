# G4 verification report — v0.5.0 RC
Actual local environment: Node v22.16.0, npm 10.9.2, TypeScript 5.8.3. No runtime dependency installation: DNS for registry.npmjs.org failed; no docker or psql executable. No access to VPS or production accounts.

| Check | Result |
|---|---|
| G3 supplied archive SHA256 | PASS |
| G1 documents + previous migration files byte comparison | PASS (24 files combined) |
| Root npm ci offline (no runtime packages) | PASS |
| G0–G3 regression | 49/49 PASS (metadata/schema count assertions adjusted for G4) |
| G4 unit and static wiring checks | 13/13 PASS |
| Total offline tests | 62/62 PASS |
| Strict TypeScript: pure rules.ts, security.ts, contracts.ts | PASS |
| Backend TS syntax transpile | 17 files PASS; not full typecheck |
| Integration test JS syntax | PASS |
| Compose/CI YAML parse | PASS; no execution |
| Full NestJS typecheck/build, Prisma validate/generate | NOT RUN |
| PostgreSQL migration, exclusion constraint, RLS, HTTP integration | NOT RUN |
| Docker, outage, CI, dependency audit, restore | NOT RUN |

13 G4 tests cover defaults, profile validation, student input, real AES-GCM encrypt/decrypt/scope, tamper, local dates, integer money/policy, revision boundary, transitions, search/filter, SQL structure, service wiring, contact list/readiness structure. Static checks do not demonstrate database behavior. Integration test prepared in apps/api/test/tutor.test.cjs; run only on isolated tutor_test. Full G3 runtime evidence was not supplied in conversation, only checklist state. No release claim. See README for implementation choices and limitations. Final packaging integrity checked separately with ZIP test and SHA256.
