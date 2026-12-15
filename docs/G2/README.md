# G2 Backend Foundation — 0.3.0 RC
G1 được bảo toàn, yêu cầu chuyển giai đoạn được hiểu là cho phép viết G2. Không phải phê duyệt pháp lý/Zalo hoặc triển khai production. Phạm vi: health + metadata, schema tối thiểu identity/workspace, repository nội bộ, contract utilities, môi trường local và CI. 79 operation G1 vẫn là thiết kế; không tạo API giả cho chức năng G3+.

| Hạng mục | Đầu ra | Nghiệm thu |
|---|---|---|
| G2.1 NestJS | apps/api/src, manifest độc lập | Chờ npm/build |
| G2.2 TS strict | tsconfig, strict check logic thuần | PASS logic thuần; full chờ |
| G2.3 PostgreSQL | compose, role init | Chờ Docker |
| G2.4 Prisma | 6 model, generate scripts | Chờ validate/generate |
| G2.5 Migration | SQL transaction + unique/check/FK/RLS | Chờ PostgreSQL |
| G2.6 Config | Fail-closed local/test, URL/port/mode | PASS offline |
| G2.7 Environment | env mẫu, tách migrator/runtime | PASS cấu trúc; chờ runtime |
| G2.8 Logging | JSON request ID, không body/token | Chờ HTTP test |
| G2.9 Error | safe body + Nest filter | PASS helper; chờ HTTP |
| G2.10 Versioning | URI /api/v1/meta | Chờ HTTP |
| G2.11 Swagger | runtime OpenAPI export | Chờ generate |
| G2.12 Health | live/ready 503 nếu DB lỗi | Chờ real DB outage |
| G2.13 Repository | membership verified actor, RLS | Chờ DB test |
| G2.14 Transaction | Serializable, composite FK, hash/version helpers | PASS helper; chờ DB test |
| G2.15 Docker | compose and Dockerfile | Chờ build |
| G2.16 CI/CD | checks pipeline, no auto deploy | Chờ Actions |
| G2.17 Security | audit and secret scan CI, local gates | Chờ audit/scan |
| G2.18 Integration | real HTTP + DB suite and outage script | Chờ environment |
| G2.19 Regression | 26 old + 11 new | PASS |
| G2.20 Acceptance | RC package, checklist | Chưa PASS toàn bộ |

## ADR bổ sung (chưa phải phê duyệt production)
- G2-ADR-01: root lockfile không phụ thuộc framework; package backend riêng để giữ G0/G1 test chạy offline. Chọn Nest 11.1.6, Prisma 6.19.0, TS 5.8.3 làm mốc tương thích dự kiến, không tuyên bố là bản mới nhất hoặc đã qua audit. Phải lock transitive + kiểm tra lỗ hổng trước nghiệm thu. Node 22 trong G2; G0/G1 vẫn nguyên.
- G2-ADR-02: chỉ 6/41 bảng logic được hiện thực vật lý; các cột nghiệp vụ G3+ thêm qua migration mới. PostgreSQL 16 local; migration owner bootstrap superuser chỉ cho container dev/test, runtime không superuser/BYPASSRLS, không quyền đọc users/sessions. G3 cần auth service thiết kế đặc quyền tối thiểu; không cấp toàn quyền tạm thời.
- G2-ADR-03: RLS áp dụng workspaces, memberships, audit_logs, idempotency_keys; mặc định không scope không thấy hàng. `set_config(...,true)` transaction-local sau xác thực (G3); repo kiểm tra membership trước callback, actor không lấy từ client body. RLS không bảo vệ chống server code bị chiếm quyền, G3 vẫn cần auth/RBAC và kiểm thử route/worker. Membership global listing và provisioning phải thiết kế riêng ở G3.
- G2-ADR-04: readiness không đồng nghĩa Zalo healthy; 503 theo G1 Error schema. `/health/live`, `/health/ready` root; `/api/v1/meta` operational extension từ G0/G1. Chỉ ba operation có controller.
- G2-ADR-05: version/Idempotency-Key/hash/conflict là primitives; unique DB constraint và transaction mẫu. Chưa có service replay result, TTL cleanup hoặc mutation routes; hiện thực tại G3/G4/G6 khi có use case. Không được claim exactly-once bên ngoài.
- G2-ADR-06: không Redis/BullMQ ở G2; queue ở G10. Không Flutter, CV, billing, session Zalo. CI test không phải CD production; staging triển khai thực chờ hạ tầng.

Nguồn kỹ thuật: https://docs.nestjs.com/faq/versions ; https://www.prisma.io/docs/orm/v6/reference/prisma-schema-reference ; https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions . Tài liệu G1 gốc trong `docs/G1`.
