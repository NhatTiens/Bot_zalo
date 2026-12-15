# G1.1 — Inventory và chiến lược kế thừa
Nguồn: Blueprint V1.0 trang 2–10; ZIP G0; Source legacy 0.4.6; test g8-parser, g82-booking, registration, teaching, salary-sync, operations; repository L-ng được nêu trong G0 LEGACY_REFERENCE. G0 là baseline thực thi; không coi tài liệu cũ là bằng chứng production. Không đọc/nhập Recovery_PRIVATE. L-ng chưa được clone lại trong G1.

| Nghiệp vụ | Nguồn | Quyết định greenfield | Mốc |
|---|---|---|---|
| Parser, nhiều môn, khối, SV/GV/KN, giới tính | parser.mjs, engine.mjs, g8-parser | port logic sau review; giữ provenance, trường mơ hồ | G9 |
| Phí 30%, ưu tiên miễn phí, đơn vị tiền | engine.mjs | cấu hình cá nhân; phí không rõ không coi 0 | G9 |
| Lịch bận, 30 phút, Sx T2/T4/T7/CN | g82-booking, g8-parser | ISO 1–7 (legacy 2–8), không sao chép số ngày thẳng | G5/G9 |
| Người đăng, nguồn nhóm, chống trùng | senders, group-source, registration | workspace + source + external ID; xác định quyền nguồn | G9/G10 |
| Nhắn riêng, thả tim, listener | legacy Zalo modules | chỉ mock/thủ công; live bị khóa theo G1.11 | G10 |
| Xác nhận, giữ lịch, tạo lớp | teaching, registration | giao dịch atomic; không coi gửi là nhận | G4/G5/G9 |
| Dashboard, push, stop, reconnect | operations, push, g85 tests | thiết kế lại lifecycle, audit, notification | G10/G13 |
| Lương theo buổi, thu trước, học bù/nghỉ, revision, backup | Blueprint trang 5, G0 ghi chú L-ng | finance ledger, lịch có hiệu lực, import tự chọn | G6/G7 |
| Intermediary, CV, subscription | Blueprint | xây mới hoàn toàn | G11/G12/G14 |

Không kế thừa server.mjs, cookie, khóa bridge, state.json, localStorage làm nguồn chuẩn. Không chạy legacy trong runtime mới. Giữ 16 test G0, 101 test legacy là bằng chứng lịch sử; thêm golden cases đã khử dữ liệu cá nhân. Cần audit license/quyền sử dụng trước phân phối.
