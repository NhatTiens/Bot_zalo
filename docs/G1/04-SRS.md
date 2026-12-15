# G1.4 — SRS v0.2.0 (design baseline)
Mỗi yêu cầu có ID, use case, phase, ưu tiên và tiêu chí có thể kiểm thử. Chưa phải chứng nhận triển khai. Nguồn chuẩn máy đọc: `requirements.json`; traceability ở `13-TRACEABILITY.csv`.

| ID | UC / Phase | Ưu tiên | Yêu cầu | Acceptance |
|---|---|---|---|---|
| FR-001 | UC01 / G3 | P0 | Đăng ký/xác minh email, đăng nhập, refresh rotation, revoke, reset mật khẩu. | Refresh tái sử dụng bị thu hồi; account chưa xác minh không mở chức năng nhạy cảm. |
| FR-002 | UC09 / G3 | P0 | Workspace personal và org; membership và RBAC kiểm tra server. | ID của tenant B trả 404, action thiếu quyền trả 403; owner cuối được bảo vệ. |
| FR-003 | UC02 / G4 | P0 | Hồ sơ môn, khối, trình độ, kinh nghiệm, học sinh và lớp. | CRUD có validation và version; không mất dữ liệu lịch sử khi archive. |
| FR-004 | UC02 / G4 | P0 | Revision lớp có ngày hiệu lực, chính sách học phí và trạng thái. | Sửa từ 15/12 không đổi kỳ trước; chồng revision bị từ chối. |
| FR-005 | UC03 / G5 | P0 | Lịch lặp ISO weekday, ngày hiệu lực, timezone, lịch bận, nghỉ, học bù. | Lịch tuần qua năm đúng; ngày CN=7; học bù liên kết buổi gốc. |
| FR-006 | UC03 / G5 | P0 | Khoảng nghỉ cá nhân, xung đột và giữ chỗ có hạn. | Gap 30 phút đúng ranh giới; hai xác nhận đồng thời chỉ một thành công nếu xung đột. |
| FR-007 | UC04 / G6 | P0 | Tính dự kiến, earned, đến hạn, thực thu, dư nợ riêng; VND integer. | Thu trước 2tr, earned 1tr vẫn hiện cash 2tr; không tính trùng học bù. |
| FR-008 | UC04 / G6 | P0 | Phiếu thu/hoàn/giảm, nhiều lần, phân bổ kỳ, đảo giao dịch. | Request replay không tạo tiền hai lần; refund không vượt receipt còn khả dụng. |
| FR-009 | UC04 / G6 | P1 | Nhắc thu phí, báo cáo tháng, tạo nội dung gửi thủ công. | Tổng theo kỳ khớp ledger; không tự nhắn phụ huynh. |
| FR-010 | UC12 / G7 | P0 | Import tùy chọn từ JSON, dry-run, mapping, export. | Import lại không trùng; sai schema reject; dữ liệu cũ không bị sửa. |
| FR-011 | UC14 / G8 | P0 | Flutter auth, cache đọc, secure storage, notification inbox. | Offline có dấu thời gian; logout xóa cache; không chạy lệnh nhạy cảm offline. |
| FR-012 | UC05 / G9 | P0 | Nhập tin được phép, parse nhiều lớp/môn, lưu nguồn và độ chắc chắn từng trường. | Mơ hồ đơn vị học phí, số buổi hoặc lịch -> review; không suy diễn thành chắc chắn. |
| FR-013 | UC05 / G9 | P0 | Matching môn, khối, mode, vùng, SV/GV/KN, giới tính yêu cầu, phí, lịch, nguồn. | Mỗi reject/review có mã lý do; rule cá nhân có version; phí chưa rõ không coi miễn phí. |
| FR-014 | UC05 / G9 | P0 | Monitor, Manual draft, simulator, chống trùng có phạm vi nguồn. | Simulator không có side effect; draft chỉ copy; mã lớp trùng khác trung gian không gộp. |
| FR-015 | UC06 / G9 | P0 | Ghi nhận gửi thủ công, offer, xác nhận lớp và tạo lịch. | Không tạo lớp khi chỉ SENT; tạo class+schedule+event một giao dịch; idempotent. |
| FR-016 | UC13 / G10 | P0 | Worker mock, outbox, lease, fencing, stop, unknown outcome. | Crash và timeout không phát lặp; stop chặn job chưa dispatch; không live mặc định. |
| FR-017 | UC13 / G10 | P0 | Capability gate theo provider/scope/account, live chỉ sau approval. | Capability chưa xác minh -> CAPABILITY_DISABLED; không nhận session legacy. |
| FR-018 | UC07 / G11 | P1 | CV PDF private, quarantine, scan, consent theo người/lớp, expiry/revoke. | Tệp chưa scan không tải; link đã revoke bị từ chối ở lần truy cập sau. |
| FR-019 | UC14 / G11 | P1 | Notification có inbox, push tối thiểu, deep link. | Push lỗi vẫn thấy inbox; lockscreen không chứa CV/tên trẻ/thu nhập. |
| FR-020 | UC08 / G12 | P0 | Recruitment, applicant, assignment, reopen; mã lớp trong org. | Chỉ manager xác nhận FILLED, một active assignment; reopen vô hiệu reply cũ. |
| FR-021 | UC08 / G12 | P1 | Phân loại đăng ký/hỏi/rút; reply draft/mock đúng lớp. | Không rõ ý định/lớp hoặc OPEN -> không phản hồi tự động. |
| FR-022 | UC10 / G13 | P0 | Admin MFA, health, audit, support, emergency control. | Admin mặc định không đọc raw message, CV, finance; stop có scope/audit. |
| FR-023 | UC11 / G14 | P0 | Entitlement, plan, trial, expiry, verified purchase/restore/refund. | Webhook replay không gia hạn hai lần; expiry vẫn CRUD lương/lịch. |
| FR-024 | UC11 / G14 | P1 | Promotion có quota, điều kiện, snapshot tại purchase. | Hai redemption cuối đồng thời không vượt quota; không sửa hồi tố. |
| FR-025 | UC12 / G3 | P0 | Xuất/xóa tài khoản, consent, thu hồi phiên, privacy request. | Xóa thu hồi session và stop; retention ngoại lệ có lý do; export có expiry. |
| NFR-001 | UC01 / G2 | P0 | API version /v1, validation, error codes, idempotency, optimistic version. | Contract tests PASS; 412 khi If-Match cũ, 409 khi idempotency payload khác. |
| NFR-002 | UC09 / G3 | P0 | Tenant isolation, least privilege, secrets không log. | Test route+background cross-tenant; 0 critical/high chưa xử lý khi release. |
| NFR-003 | UC10 / G13 | P0 | Metrics và audit tách payload; health process/ready/connection riêng. | Crash alert, quiet group không bị kết luận offline từ last message. |
| NFR-004 | UC12 / G7 | P0 | Backup mã hóa ngoài VPS, restore, deletion tombstone. | Restore drill RPO ≤1h/RTO ≤4h mục tiêu production; không tái sinh dữ liệu đã xóa. |
| NFR-005 | UC14 / G15 | P1 | API P95 <500ms (CRUD), 99.9% backend/tháng mục tiêu. | Load profile 50 concurrent CRUD, 10 rps; xác nhận lại capacity trước scale. |
| NFR-006 | UC05 / G15 | P0 | Regression, golden corpus, concurrency và soak test. | 100% test bắt buộc PASS; 7 ngày soak; không external action trái quyền. |
| NFR-007 | UC14 / G15 | P0 | Accessibility, iOS/Android thật, privacy và store compliance. | Kiểm tra device matrix, screen reader, deletion, billing sandbox; không claim approved. |

## Quy ước chung
Mọi ngày lịch là local date (YYYY-MM-DD), thời điểm thực là RFC3339 UTC, timezone IANA. ISO weekday 1=thứ 2, 7=CN. Money VND số nguyên, không float. Phân biệt quyền tenant, entitlement và capability: cả ba phải đạt nếu liên quan. Lỗi có code, requestId, không có stack/payload riêng tư. Không thay đổi production hay nhập dữ liệu cũ bắt buộc.
