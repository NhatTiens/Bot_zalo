# G1.2 — Actors và use cases

| Actor | Mục tiêu | Quyền |
|---|---|---|
| Tutor | quản lý lớp/lịch/lương, nhận cơ hội, xác nhận lớp | personal workspace của mình |
| Org Owner | quản lý tổ chức, nhân viên, tuyển lớp | toàn quyền nghiệp vụ org, không đọc personal data |
| Manager | quản lý tuyển lớp và xác nhận giao | org được cấp quyền |
| Recruiter | tạo lớp, xét ứng viên | không xác nhận giao nếu không được cấp |
| Viewer | đọc thống kê đã cấp | không sửa |
| Platform Admin | vận hành, quyền dịch vụ | MFA, không mặc định đọc dữ liệu khách |
| Support | ticket, metadata | truy cập tạm thời có lý do, audit |
| Worker | tác vụ đã cấp | service identity giới hạn workspace, không có quyền admin |

| UC | Actor / tiền điều kiện | Luồng chính | Ngoại lệ / hậu điều kiện |
|---|---|---|---|
| UC01 | Khách | đăng ký, xác minh email, login, tạo personal workspace | token revoke, không đăng nhập khi khóa |
| UC02 | Tutor | tạo học sinh/lớp, chọn chính sách học phí, lịch hiệu lực | invalid -> 422; lịch sử giữ nguyên |
| UC03 | Tutor | lịch bận, kiểm tra lịch, xác nhận ngoại lệ thủ công | xung đột -> 409; bot không được override |
| UC04 | Tutor | xem kỳ thu, ghi phiếu thu một phần/thu trước | giao dịch idempotent, hoàn tiền tham chiếu phiếu gốc |
| UC05 | Tutor | dán tin được phép, parser, matching, duyệt draft, copy sang Zalo | thiếu thông tin -> REVIEW; không gửi thật |
| UC06 | Tutor | ghi nhận đã gửi thủ công, nhận đề nghị, xác nhận giao, tạo lớp | double submit trả cùng lớp; conflict 409 |
| UC07 | Tutor | tải CV, kiểm tra, chia sẻ có consent, thu hồi | hết hạn/tệp lỗi -> từ chối; bản đã tải không thể thu hồi |
| UC08 | Manager | tạo lớp, mở tuyển, thêm ứng viên, chọn, xác nhận | hai người xác nhận -> chỉ một assignment hiệu lực; reopen có audit |
| UC09 | Owner | mời nhân viên, đổi vai trò, thu hồi | owner cuối không thể rời trước chuyển quyền |
| UC10 | Admin | xem health, xử lý ticket, stop, audit | không đọc payload mặc định; stop không thu hồi hành động đã gửi |
| UC11 | Subscriber | mua, restore, gia hạn, hết hạn | entitlement từ server; lương miễn phí không khóa |
| UC12 | User | export, xóa tài khoản, import có dry-run | xác minh danh tính, retention hợp lệ, không tự nhập Recovery |
| UC13 | Worker | nhận job hợp lệ, kiểm tra version/quyền, mock | timeout -> UNKNOWN; không retry mù |
| UC14 | Mobile user | đọc cache, xem thông báo, reconnect | hiển thị dữ liệu cũ; không gửi lệnh nhạy cảm offline |

UI route map: login/verify/reset → workspace chooser → Tutor tabs Home, Lớp, Lịch, Thu nhập, Bot; Hồ sơ/CV/Thông báo/Cài đặt trong menu. Org tabs Home, Tuyển lớp, Ứng viên, Bot, Cài đặt. Admin Web riêng. Mỗi màn hình có loading, empty, error, unauthorized và retry an toàn; iOS safe area, Android back; cỡ chữ có thể tăng để hỗ trợ accessibility.
