# G0 — Kiểm chứng cục bộ

- Node.js 22.16.0, npm 10.9.2, TypeScript CLI 5.8.3 (có sẵn trong môi trường kiểm thử).
- `npm ci --offline --ignore-scripts`: PASS.
- `npm test`: 16/16 PASS (13 mới gồm HTTP smoke + domain/mock, 3 test tham chiếu).
- TypeScript strict typecheck cho packages/domain và packages/integration: PASS (CLI toàn cục; chưa tích hợp vào CI).
- Legacy test tách riêng: 101/101 PASS; không tính vào 16 test của dự án mới.
- Checksum hai gói nguồn/phục hồi: khớp.
- GitHub Actions chỉ là cấu hình mẫu, chưa chạy trên GitHub. NestJS, database, Flutter, production và tích hợp Zalo thật chưa được triển khai hoặc nghiệm thu.
- Không clone được repository Lương Gia Sư trong môi trường build; chỉ lưu liên kết và ghi chú nghiệp vụ.

## Nhật ký test mới

```text

> zalo-auto-tutor-platform@0.1.0 test
> node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/api.test.mjs tests/domain.test.mjs tests/reference.test.mjs

TAP version 13
# Subtest: local HTTP smoke: health, metadata, 404, 405
ok 1 - local HTTP smoke: health, metadata, 404, 405
  ---
  duration_ms: 27.568436
  type: 'test'
  ...
# Subtest: calendar rejects overlap
ok 2 - calendar rejects overlap
  ---
  duration_ms: 1.322808
  type: 'test'
  ...
# Subtest: calendar accepts exact gap
ok 3 - calendar accepts exact gap
  ---
  duration_ms: 0.16558
  type: 'test'
  ...
# Subtest: calendar detects one minute gap violation
ok 4 - calendar detects one minute gap violation
  ---
  duration_ms: 0.200864
  type: 'test'
  ...
# Subtest: calendar handles Sunday to Monday
ok 5 - calendar handles Sunday to Monday
  ---
  duration_ms: 0.156897
  type: 'test'
  ...
# Subtest: calendar rejects invalid slots
ok 6 - calendar rejects invalid slots
  ---
  duration_ms: 0.51649
  type: 'test'
  ...
# Subtest: finance separates receipts and refunds
ok 7 - finance separates receipts and refunds
  ---
  duration_ms: 0.280544
  type: 'test'
  ...
# Subtest: finance rejects duplicate entries
ok 8 - finance rejects duplicate entries
  ---
  duration_ms: 0.22473
  type: 'test'
  ...
# Subtest: finance rejects fractional VND
ok 9 - finance rejects fractional VND
  ---
  duration_ms: 0.182515
  type: 'test'
  ...
# Subtest: application cannot skip review
ok 10 - application cannot skip review
  ---
  duration_ms: 1.308686
  type: 'test'
  ...
# Subtest: application requires explicit confirmation
ok 11 - application requires explicit confirmation
  ---
  duration_ms: 0.51666
  type: 'test'
  ...
# Subtest: application local confirmation
ok 12 - application local confirmation
  ---
  duration_ms: 0.201955
  type: 'test'
  ...
# Subtest: mock never delivers messages
ok 13 - mock never delivers messages
  ---
  duration_ms: 0.164749
  type: 'test'
  ...
# Subtest: legacy reference parses synthetic class
ok 14 - legacy reference parses synthetic class
  ---
  duration_ms: 14.042638
  type: 'test'
  ...
# Subtest: legacy reference splits multiple subjects
ok 15 - legacy reference splits multiple subjects
  ---
  duration_ms: 2.082215
  type: 'test'
  ...
# Subtest: legacy reference 30-minute boundary
ok 16 - legacy reference 30-minute boundary
  ---
  duration_ms: 0.219281
  type: 'test'
  ...
1..16
# tests 16
# suites 0
# pass 16
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 380.443011

```
