# Kiến trúc đích — đề xuất, chưa phê duyệt
Greenfield modular monolith: Flutter / React Admin → HTTPS REST → NestJS → PostgreSQL; worker nghiệp vụ độc lập, Redis/BullMQ khi cần; private object storage cho CV; notification service. G0 dùng Node HTTP chỉ để smoke test, không phải framework production.

## Quyết định
- ADR-001: dự án mới, độc lập; legacy chỉ dùng để nghiên cứu, test đối chiếu hoặc port logic đã review.
- ADR-002: PostgreSQL là nguồn chuẩn; không dùng dữ liệu production trong development.
- ADR-003: mặc định không có external action; chỉ tích hợp được phép, có kiểm chứng và quyền rõ ràng.
- ADR-004: quản lý lịch/lớp/lương miễn phí theo định hướng; không thu hộ phí nhận lớp, không marketplace/chat nội bộ.
- ADR-005: NestJS/Prisma, Flutter/Riverpod, React là công nghệ đề xuất, kiểm chứng dependency và môi trường tại G2/G8.
- ADR-006: ISO weekday, timezone Asia/Ho_Chi_Minh mặc định có thể cấu hình; tiền VND số nguyên; lưu lịch sử thay đổi.
- ADR-007: no mandatory migration; chỉ import chủ động, có dry-run và đối chiếu.

## Ranh giới dữ liệu
Personal workspace và organization workspace tách quyền; chỉ chia sẻ CV theo sự đồng ý. Calendar và finance không phụ thuộc Zalo. Quyền được kiểm tra ở backend, không tin tenant ID từ client. Thiết kế ERD, API, state machine và threat model ở G1.

## G1 baseline
Xem [G1 Design Pack](G1/README.md) và [Architecture review](G1/14-ARCHITECTURE-REVIEW.md) để biết quyết định chi tiết, điều kiện và blocker. Các tài liệu G1 thay thế các ghi chú sơ bộ G0 nếu có khác biệt; chưa phải triển khai.

## G2 physical foundation RC
Xem `docs/G2/README.md` cho ADR bổ sung. NestJS implementation dự kiến phục vụ 3 endpoint nền tảng, Prisma 6 model và RLS; backend full build/DB validation chưa chạy do môi trường. G1 thiết kế vẫn giữ nguyên. Không kích hoạt live integration.
