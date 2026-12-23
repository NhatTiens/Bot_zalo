# Roadmap greenfield V2.0 — bản khởi tạo
Không có deadline cứng; chuyển giai đoạn khi nghiệm thu. P0 là điều kiện chặn release, P1 quan trọng, P2 mở rộng. Mốc G cũ chỉ là lịch sử tham chiếu; không cần đóng G8 legacy để bắt đầu nền tảng mới. Không coi module placeholder là tính năng hoàn thành.

| Mốc | Phạm vi | Phụ thuộc | Điều kiện nghiệm thu |
|---|---|---|---|
| G0 | Root, CI template, dev smoke, tài liệu | — | Chạy test cục bộ, không external action, không bí mật |
| G1 | PRD/SRS, ERD, API, state machine, ADR, threat model, kiểm chứng Zalo và store | G0 | Yêu cầu được duyệt; go/no-go riêng từng capability |
| G2 | NestJS, TS strict, Prisma, PostgreSQL, staging, CI/CD | G1 | Build, migration rollback, smoke, test staging |
| G3 | Auth, RBAC, workspace, session, audit | G2 | Không truy cập chéo tenant; revoke session |
| G4 | Gia sư, học sinh, lớp, revision | G3 | CRUD, lịch sử, kiểm tra quyền |
| G5 | Calendar engine, lịch bận, giữ chỗ, recurrence | G4 | Xung đột, race, ngày hiệu lực, DST/timezone |
| G6 | Finance ledger, thu trước, thu theo buổi, hoàn/giảm | G4,G5 | Đối chiếu golden cases, không tính trùng |
| G7 | Import tùy chọn từ legacy, export và backup | G4–G6 | Dry-run, đối chiếu tiền/lịch, nhập lại không trùng |
| G8 | Flutter app foundation, login, cache, thông báo | G3 | Android/iOS thật, phiên và offline đọc |
| G9 | Tutor Bot parser/matching, simulator, review | G4,G5 | Bộ test tiếng Việt, dữ liệu giả/ẩn danh, không gửi tự động |
| G10 | Worker mock, queue/outbox, lifecycle, safety gate | G2,G3,G9 | Restart, concurrency, stop, unknown send; tích hợp thật chỉ khi G1 cho phép |
| G11 | Tutor App, CV private, thông báo, quản lý lương | G5,G6,G8,G9 | Luồng gia sư end-to-end và phân quyền CV |
| G12 | Intermediary: tổ chức, lớp, ứng viên, giao lớp, reply mock | G3,G10 | FILLED xác nhận, reopen, không phản hồi sai |
| G13 | Admin, support, metrics, incident runbook | G3,G10,G12 | MFA, audit, least privilege, alert và restore |
| G14 | Billing, entitlement, trial, promotion, store billing | G1,G3,G13 | Webhook idempotency, hết hạn không khóa dữ liệu miễn phí |
| G15 | Alpha/Beta, security, load, recovery, store | G7,G11–G14 | Không lỗi nghiêm trọng, nghiệm thu thiết bị thật, kiểm chứng tuân thủ |
| G16 | Commercial release và tối ưu | G15 | Go/no-go thương mại; theo dõi SLO, hỗ trợ và rollback |

## G1 — đã tạo bộ đặc tả, chờ owner duyệt
G1.1 inventory chức năng cũ và mới; G1.2 persona/use cases; G1.3 scope MVP; G1.4 SRS và acceptance criteria; G1.5 domain model; G1.6 ERD; G1.7 API contract; G1.8 state machines; G1.9 data retention/consent; G1.10 threat model; G1.11 capability matrix Zalo (đọc nhóm, nhắn, tệp, reaction); G1.12 store/billing feasibility; G1.13 test master plan; G1.14 architecture review.

## Definition of Done
Yêu cầu và test ID truy vết; code review; lint/typecheck khi có toolchain; unit/integration/E2E phù hợp; kiểm tra quyền và lỗi; tài liệu; backup/rollback nếu ảnh hưởng dữ liệu; bằng chứng nghiệm thu. G0 không chứng minh khả năng production.

G1 deliverables: [index](G1/README.md). G2 core development không phụ thuộc việc được cấp quyền live Zalo.

## G2 — v0.3.0 RC (implementation, acceptance pending)
Đã viết backend foundation và physical slice; 37 offline test PASS. Dependency registry/Docker/PostgreSQL chưa khả dụng trong môi trường đóng gói. Chờ build thật, migration, RLS, integration, outage, security, CI và restore evidence. Xem [G2](G2/README.md). Bản G3 tiếp tục từ G2 RC; người dùng đánh dấu checklist G2, chưa có log độc lập trong phiên này.

## G3 — v0.4.0 RC
Identity, session, RBAC, workspace và privacy request slice đã viết. 49 offline test PASS; HTTP/DB integration, dependency audit, email thật, ownership transfer và privacy fulfillment còn mở. Xem [G3](G3/README.md). Không mở G4 trước khi nghiệm thu các điều kiện lõi.

## G4 — Tutor Management RC
0.5.0: profile, student, class, effective fee revisions, status history, private workspace scope, 62 local tests. G3 checklist reported complete by user; independent runtime evidence unavailable. G4 database/HTTP/CI/security acceptance pending. See [G4](G4/README.md). Next G5 Calendar Engine after acceptance.

## G5 — Smart Calendar Engine RC
0.6.0: G4.1 hotfix included; user reported G2–G4 integration 3/3 PASS. 79 local regression tests pass. Four calendar tables and 21 routes written; bounded recurrence, absence/makeup, profile gap, completeness and reservation safety. G5 HTTP/DB gate pending; G6 Finance Engine next after acceptance. See [G5](G5/README.md).

## G6 — Finance Engine RC
0.7.0: user marked G5 checklist complete, no G5 runtime log supplied in this turn. Adds 3 finance tables, 13 API operations, forecast/elapsed/earned, immutable invoice + ledger, partial receipts/refunds/discounts/credit allocation and cash reporting. See [G6](G6/README.md). Package rules, discount/expense reversal, period close and full historical reporting open. HTTP/database gate pending; do not advance to G7 without passing core integration and deciding G6.1 outstanding scope.

## G6.1 — Finance completion v0.7.1 RC
Owner marked G6 checklist complete, not independent runtime evidence. G6.1 adds package contracts, explicit usage, expiry/extension/cancel, compensating discount/surcharge/expense entries, cash close snapshots and standard-policy aggregate forecast. 108 local tests pass. Six runtime integration suites pending. Remaining limits: explicit manual refund settlement, no usage reversal or automatic rollover, no full accrual close or aggregate package forecast. See [G6.1](G6.1/README.md). G7 remains the next numbered phase after runtime acceptance and outstanding scope decision.

## G7 — Data Management v0.8.0 RC
Owner marked G6.1 checklist complete; not independent runtime evidence. Personal JSON/XLSX export and privacy export, strict starter import with atomic reauth and preview digest, local V6 analysis, authenticated encrypted local dump and synthetic restore rehearsal. No new tables; six migrations preserved, readiness now checks 24. 124 local tests pass; 7 HTTP suites and actual restore drill pending. Full historical legacy import, legal deletion executor/tombstones and production recovery/retention remain explicit release blockers or need scope decision. See [G7](G7/README.md). G8 Mobile Foundation next after scope and runtime acceptance.

## G8 — Mobile Foundation v0.9.0 RC
Owner explicitly reports G7 all PASS, including checklist; independent runtime log not supplied. Flutter source with identity UI, secure refresh design, Riverpod, workspace switching, read-only class/student/calendar/forecast screens, organization navigation shell, and generation scripts for Android/iOS. 130 Node regression/static tests pass. Flutter SDK unavailable here: 8 unit/widget and 2 native tests (storage round trip and mock HTTP navigation) written but not executed; Android/iOS builds, plugin and real backend smoke pending. Persistent offline business data cache deferred, no production endpoint. See [G8](G8/README.md). G9 Tutor Bot Engine next after acceptance/deferral decision.

## G15 — 0.15.0-rc.1 controlled pilot (release candidate, not commercial release)
- G15.1: integrated baseline, frozen historical installer fixtures, full offline suite, actual synthetic PostgreSQL/manual/GMF smoke and backend tests.
- G15.2: conditional inbound authorization interlock, redacted per-workspace status, worker queue monitoring and one-event manual input in Web. Existing parser, matching, drafts and inbox are reused. GMF configuration or history does not verify live provider delivery.
- G15 acceptance: browser synthetic, admin DB, concurrent replay, outage/recovery, independent production/security/device/beta gates. See [acceptance matrix](G15/README.md). G16 is blocked until owner signs off on remaining deployment and beta gates; release candidate does not mean all external gates are complete.

## G15.3 / G15.4 — 0.15.0-rc.2
Owner reports G15.2 Windows pilot steps 1–8 PASS (synthetic only). Implemented the next two engineering slices: [G15.3 reliability/recovery](G15.3/README.md) and [G15.4 private HTTPS staging/security](G15.4/README.md). Run the combined disposable Windows/Linux rehearsal before closing them. Production hostname, independent security review, real provider and true device gates remain open.
- G15.5 (proposed next): officially authorized OA/GMF inbound provider trial; distinct reviewed HTTPS ingress, no live connection until owner rights/scope are verified.
- G15.6: [official Zalo Bot Platform local consent RC](G15.6/README.md), separate from G15.5 OA; live private/group acceptance pending. Closed beta and real mobile device acceptance remain separate release gates.
- G16 remains blocked on external release gates.
