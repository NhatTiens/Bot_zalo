# G2 Verification — v0.3.0 RC

## Đã chạy thật trong môi trường xây dựng
- SHA256 gói G1: MATCH với checksum đã cung cấp.
- Node 22.16.0 / npm 10.9.2; root npm ci: PASS (root không dependency ngoài).
- Regression G0/G1: 26 PASS. 11 test G2 offline: PASS. Tổng 37/37.
- TypeScript 5.8.3 strict check cho `config.ts`, `contracts.ts` dùng @types/node cục bộ: PASS.
- Transpile/syntax check 10 tệp TS backend: 0 syntax diagnostics. Không tương đương typecheck đầy đủ với framework.
- 21 tệp docs/G1 byte-for-byte không đổi so với ZIP đầu vào; YAML parse compose/CI: PASS cấu trúc.
- Node --check cho migration wrapper và integration test: PASS cú pháp.

## Bị chặn / chưa chạy
- npm registry DNS: EAI_AGAIN; không tải NestJS/Prisma/dependencies. Chưa tạo backend lockfile, chưa build thật hay kiểm tra dependency compatibility/audit.
- Không có docker, postgres, psql; Prisma validate/generate/migrate, PostgreSQL RLS/constraint/concurrency, HTTP integration và outage, backup/restore, Docker build chưa chạy.
- GitHub Actions mới là cấu hình, chưa chạy ở repo. Chưa chạy gitleaks hoặc security audit. CI chưa chứng minh reproducibility cho đến khi backend lockfile được review và commit.
- Không kiểm tra thiết bị thật, Zalo, production, không thay đổi VPS. Không có dữ liệu cá nhân hoặc session từ Recovery.

## Gate để chốt G2 PASS
1. Cài dependency, sinh lockfile, review/audit, commit lockfile; npm ci backend.
2. Prisma validate/generate, TS typecheck/build thật.
3. Postgres isolated migration hai lần, xác nhận constraints, RLS và role; integration tests PASS, outage/return readiness PASS.
4. Docker build + local smoke và staging tương đương; thử backup/restore trên DB test, ghi evidence.
5. GitHub Actions hai job PASS, security scan, xử lý lỗi high/critical; review G2 architecture decisions.
6. Chủ dự án xác nhận nghiệm thu. Sau đó mới đánh dấu G2 PASS và bắt đầu G3 chính thức.

Status: IMPLEMENTATION_RC / ACCEPTANCE_PENDING. Không đánh đồng 37 test offline với kiểm thử backend/DB thật.
