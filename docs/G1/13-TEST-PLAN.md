# G1.13 — Master test plan
G0 regression vẫn chạy. Các AT-* dưới đây là acceptance tests thiết kế, CHƯA chạy trên phần mềm chưa xây. Traceability CSV liên kết 32 yêu cầu. G1 contract tests chỉ xác minh consistency, không phải E2E sản phẩm.

| Test layer | Setup | Gate |
|---|---|---|
| Unit | pure domain, synthetic fixtures, frozen time | parser/calendar/finance rules |
| Integration | PostgreSQL thật test container, Redis mock/real theo phase | tenant, FK, transaction, unique, idempotency |
| Contract | OpenAPI schema validation, request/response, negative tests | API version/error/auth |
| E2E | staging, test identities, mock provider | tutor/org/billing flows |
| Mobile | Android/iOS thật, offline/reconnect, accessibility | login, notification, deletion |
| Security | synthetic tenant A/B, admin scopes, scan | 0 unresolved critical/high at release |
| Load/recovery | 50 concurrent CRUD, 10 rps baseline; kill/restart; restore | p95 <500ms target, RPO/RTO measured |
| Soak | 7 days synthetic or approved pilot, no unapproved external traffic | memory/queue/error trend, incident logs |

| Golden / negative case | Expected |
|---|---|
| T2,4,7,CN tối 7h30, 2b/tuần 90p | ISO [1,3,6,7], choose 2 feasible; explicit 19:30; not all required |
| T2/T4 bận, gap 30m | chọn T7/CN nếu đủ điều kiện; 29m gap fail, 30m pass |
| 3.5tr/12b, SV#nam | 3,500,000 per package 12; không tự suy ra tháng; nam requirement |
| 1.7tr không đơn vị | review nếu không có quy ước nguồn đã xác minh |
| phí không rõ / 0% / >30% | review / free preference / reject khi user max=30 |
| một tin nhiều môn | giữ provenance, tách khi đủ căn cứ; không nhân tiền/lịch mơ hồ |
| cùng mã lớp hai nguồn khác | không gộp theo code đơn độc |
| SENT_MANUAL chưa có offer | không xác nhận/tạo lớp |
| double confirmation, overlapping schedule | cùng key trả cùng class; hai lớp xung đột thì một thành công |
| advance invoice 2tr, earned 1tr, receipt 1.5tr | due=2tr, outstanding=.5tr; cash và earned riêng |
| refund .2tr / giảm invoice .2tr | cash 1.3tr; outstanding .7tr hoặc .5tr nếu giảm invoice |
| học bù thay thế / học thêm | cùng obligation không double charge; học thêm obligation khác |
| receipt refund vượt số dư | 422/409, ledger không đổi |
| tenant B ID / admin đọc CV | 404 / denied, no leak |
| CV revoked / expired / quarantine | deny; file tải trước không thu hồi được |
| queue stop/race/unknown | job chưa dispatch bị chặn; unknown không retry mù |
| FILLED reopen | invalidate reply; OPEN không trả lớp đầy |
| webhook replay / hết thuê bao | no double entitlement; calendar/finance vẫn chạy |
| import lần 2 / restore sau xóa | không duplicate; tombstone áp lại |

Test data: synthetic only or anonymized with authorization; never Recovery_PRIVATE. Golden fixtures freeze locale, timezone, policy version; labels manually reviewed. Parser accuracy evaluation held-out dataset >=200 synthetic/authorized de-identified examples, report per-field precision/recall and review rate; 95% critical-field accuracy target subject to approval. No unsafe auto decisions from uncertain fields. Evidence: commit hash, runtime, fixture version, command, output, environment, pass/fail/blocked, reviewer. Any change to requirement IDs updates traceability and test. Test exclusions documented.
