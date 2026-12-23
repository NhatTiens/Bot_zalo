# G15.8 · Kết quả kiểm thử

Bản vá dựa trên G15.7 Personal QR có bản sửa webhook G15.6.

| Phạm vi | Kết quả |
| --- | --- |
| Build TypeScript với Node 22.22.0 | Đạt |
| npm test | 460 đạt, 0 lỗi, 2 bài Windows DPAPI bỏ qua trên Linux |
| API và PostgreSQL 16.16 | 18/18 đạt |
| Nghiệm thu G15.8 riêng | 4/4 chặng đạt trên PostgreSQL thật, dùng pg_dump và pg_restore 16.16, driver khởi động PostgreSQL cục bộ và hồ sơ giả lập thay cho Windows DPAPI |
| Lưu dữ liệu | Đăng nhập lại, lịch bận, thông tin liên hệ được mã hóa, 2 mức bộ lọc, lịch sử, nhóm và trạng thái Worker giữ đúng qua khởi động lại |
| Phục hồi | Từ chối tệp bị sửa, nạp sang database trống, vô hiệu phiên cũ, kiểm tra quyền, tắt Worker, quay lại database trước, đặt lại mật khẩu |
| Lịch sử dài | 1.002 kết quả với phân trang và bản mới nhất ở đầu |
| Chromium | Hai lần mở lại, hai nhóm được chọn sẵn, sao lưu thủ công, lọc trùng xuyên phiên, màn hình 390px |
| PowerShell 7.6.9 trên Linux | Kiểm tra cú pháp, tham số và đường truyền mật khẩu với chương trình con mô phỏng |
| Docker Compose 2.40.3 | Kiểm tra config, cổng loopback, đường dẫn init và volume external |

Cần chạy -TestOnly trên máy Windows để xác nhận Docker Desktop và Windows DPAPI. Chưa đăng nhập Zalo thật bằng phiên bản G15.8 trong môi trường kiểm thử này. Hướng dẫn nghiệm thu thực tế nằm trong README.md cùng thư mục.
