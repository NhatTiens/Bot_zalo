# G1 — Báo cáo kiểm chứng cục bộ
Ngày: 09/12/2026. Node.js 22.16.0; npm 10.9.2; TypeScript CLI toàn cục. G0 ZIP checksum đã đối chiếu.

| Check | Kết quả |
|---|---|
| npm ci --offline --ignore-scripts | PASS |
| G0 regression | 16/16 PASS |
| G1 design consistency | 10/10 PASS |
| TypeScript strict (domain/integration G0) | PASS |
| JSON Schema draft 2020-12 meta-validation | 66 component schemas + parameter/response schemas PASS |
| Requirement CSV coverage | 32/32 |
| Logical entities / API operations / machines | 41 / 79 / 6 |

Không có OpenAPI spec validator chuyên dụng trong môi trường; chỉ kiểm tra cấu trúc nội bộ, $ref, scope, schema và liên kết requirement. Không chạy PostgreSQL, Prisma, NestJS, thiết bị, store sandbox hoặc Zalo thật. CI chỉ có template, chưa chạy remote. Kết quả legacy 101/101 là bằng chứng lần trước, không chạy lại trong G1. Không có sự chấp thuận của owner/provider/pháp chế; G1 design ready, external live gate đóng.

## npm test log
```text

> zalo-auto-tutor-platform@0.2.0 test
> node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/api.test.mjs tests/domain.test.mjs tests/reference.test.mjs tests/g1-contract.test.mjs

TAP version 13
# Subtest: local HTTP smoke: health, metadata, 404, 405
ok 1 - local HTTP smoke: health, metadata, 404, 405
  ---
  duration_ms: 39.492389
  type: 'test'
  ...
# Subtest: calendar rejects overlap
ok 2 - calendar rejects overlap
  ---
  duration_ms: 0.864875
  type: 'test'
  ...
# Subtest: calendar accepts exact gap
ok 3 - calendar accepts exact gap
  ---
  duration_ms: 0.103927
  type: 'test'
  ...
# Subtest: calendar detects one minute gap violation
ok 4 - calendar detects one minute gap violation
  ---
  duration_ms: 0.120151
  type: 'test'
  ...
# Subtest: calendar handles Sunday to Monday
ok 5 - calendar handles Sunday to Monday
  ---
  duration_ms: 0.097987
  type: 'test'
  ...
# Subtest: calendar rejects invalid slots
ok 6 - calendar rejects invalid slots
  ---
  duration_ms: 0.347534
  type: 'test'
  ...
# Subtest: finance separates receipts and refunds
ok 7 - finance separates receipts and refunds
  ---
  duration_ms: 0.160893
  type: 'test'
  ...
# Subtest: finance rejects duplicate entries
ok 8 - finance rejects duplicate entries
  ---
  duration_ms: 0.118008
  type: 'test'
  ...
# Subtest: finance rejects fractional VND
ok 9 - finance rejects fractional VND
  ---
  duration_ms: 0.104898
  type: 'test'
  ...
# Subtest: application cannot skip review
ok 10 - application cannot skip review
  ---
  duration_ms: 0.321315
  type: 'test'
  ...
# Subtest: application requires explicit confirmation
ok 11 - application requires explicit confirmation
  ---
  duration_ms: 0.333373
  type: 'test'
  ...
# Subtest: application local confirmation
ok 12 - application local confirmation
  ---
  duration_ms: 0.126081
  type: 'test'
  ...
# Subtest: mock never delivers messages
ok 13 - mock never delivers messages
  ---
  duration_ms: 0.097577
  type: 'test'
  ...
# Subtest: G1: all 14 work items have design artifacts
ok 14 - G1: all 14 work items have design artifacts
  ---
  duration_ms: 1.397519
  type: 'test'
  ...
# Subtest: G1: requirements and test IDs unique and traced
ok 15 - G1: requirements and test IDs unique and traced
  ---
  duration_ms: 0.759236
  type: 'test'
  ...
# Subtest: G1: OpenAPI operation IDs unique, requirement links valid
ok 16 - G1: OpenAPI operation IDs unique, requirement links valid
  ---
  duration_ms: 0.349397
  type: 'test'
  ...
# Subtest: G1: all local OpenAPI refs resolve
ok 17 - G1: all local OpenAPI refs resolve
  ---
  duration_ms: 4.44056
  type: 'test'
  ...
# Subtest: G1: workspace selector and path params required
ok 18 - G1: workspace selector and path params required
  ---
  duration_ms: 1.563209
  type: 'test'
  ...
# Subtest: G1: no live send API; drafts explicitly not delivered
ok 19 - G1: no live send API; drafts explicitly not delivered
  ---
  duration_ms: 0.299031
  type: 'test'
  ...
# Subtest: G1: tenant model contains workspace keys and scoped primary identity
ok 20 - G1: tenant model contains workspace keys and scoped primary identity
  ---
  duration_ms: 0.296517
  type: 'test'
  ...
# Subtest: G1: all state machine transition and guard references exist
ok 21 - G1: all state machine transition and guard references exist
  ---
  duration_ms: 0.387674
  type: 'test'
  ...
# Subtest: G1: application confirmation and recruitment reopen guarded
ok 22 - G1: application confirmation and recruitment reopen guarded
  ---
  duration_ms: 0.383428
  type: 'test'
  ...
# Subtest: G1: external capability gates fail closed
ok 23 - G1: external capability gates fail closed
  ---
  duration_ms: 0.45706
  type: 'test'
  ...
# Subtest: legacy reference parses synthetic class
ok 24 - legacy reference parses synthetic class
  ---
  duration_ms: 6.968374
  type: 'test'
  ...
# Subtest: legacy reference splits multiple subjects
ok 25 - legacy reference splits multiple subjects
  ---
  duration_ms: 2.216434
  type: 'test'
  ...
# Subtest: legacy reference 30-minute boundary
ok 26 - legacy reference 30-minute boundary
  ---
  duration_ms: 0.193252
  type: 'test'
  ...
1..26
# tests 26
# suites 0
# pass 26
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 295.09287

```
