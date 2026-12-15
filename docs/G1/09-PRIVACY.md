# G1.9 — Privacy, consent và lifecycle
Đây là thiết kế kỹ thuật đề xuất, không phải ý kiến pháp lý. Căn cứ kiểm tra: Luật 91/2025/QH15, NĐ 356/2025/NĐ-CP; hướng dẫn của Chính phủ về dữ liệu trẻ em. Xem nguồn tại 11-12-FEASIBILITY.md. Pháp chế cần xác định vai trò xử lý, căn cứ hợp pháp, hồ sơ đánh giá tác động và chuyển dữ liệu ra nước ngoài nếu có, nghĩa vụ thông báo sự cố và thời hạn cụ thể trước pilot thật.

| Dữ liệu | Mục đích / phạm vi | Lưu giữ mặc định đề xuất |
|---|---|---|
| Identity và session | auth, security; hash/secure store | session revoke ngay; metadata 90 ngày |
| Tin nguồn | parse tin người dùng có quyền cung cấp | raw tối đa 7 ngày, ưu tiên không lưu raw; kết quả tối thiểu 90 ngày |
| Học sinh/phụ huynh | lớp và học phí; alias mặc định, contact tùy chọn | tới khi xóa hoặc kết thúc mục đích; không mặc định giữ địa chỉ chi tiết |
| Lịch/lương | quản lý cá nhân | tới khi người dùng xóa; retention theo nghĩa vụ thực tế nếu có |
| CV | chia sẻ theo người/lớp | file tới khi xóa; share tối đa 7 ngày, mặc định 24h |
| Push | báo sự kiện | token revoke khi logout; không có PII trong lockscreen payload |
| Audit | security và truy vết | 180 ngày đề xuất; metadata tối thiểu, không token/raw CV |
| Billing | giao dịch thuê bao | theo nghĩa vụ kế toán/thuế đã được xác minh, tách ledger cá nhân |
| Backup | recovery | rolling 30 ngày đề xuất, mã hóa; deletion tombstone áp lại sau restore |

Thu thập tối thiểu, không bắt upload CV hoặc số điện thoại. Chỉ người trưởng thành dùng app quản lý ở MVP; điều này không loại trừ trách nhiệm với dữ liệu trẻ em. Không thu CCCD/hồ sơ nhạy cảm mặc định; gia sư phải có căn cứ phù hợp trước lưu thông tin học sinh; đánh giá quyền người đại diện, consent khi cần, xóa và hạn chế xử lý. Không dùng tin nhắn/hồ sơ huấn luyện AI mặc định. Không bán dữ liệu.

Consent log: subject/actor, purpose, scope/recipient, policy version, timestamp, revoke timestamp; không coi đồng ý điều khoản là đồng ý mọi chia sẻ. Quyền thu hồi CV chặn truy cập mới nhưng không xóa bản đã tải. URL ký sẵn tồn tại tới expiry, vì vậy dùng gateway kiểm tra revoke trước mỗi lượt hoặc TTL cực ngắn với cảnh báo.

Xóa: reauth → ghi privacy request → stop worker/thu hồi token/device/share → export nếu yêu cầu → xóa/ẩn danh dữ liệu theo inventory → giữ tối thiểu ngoại lệ có căn cứ → ghi tombstone cho backup → xác nhận hoàn tất. Mục tiêu xử lý 30 ngày hoặc sớm hơn nếu pháp luật yêu cầu; chưa chốt SLA pháp lý. Xóa personal workspace không xóa org chung; owner phải chuyển quyền hợp lệ, hỗ trợ không được cản trở quyền xóa. Export mã hóa/private link 24h, log access. Phân quyền support theo ticket, TTL, audit.
