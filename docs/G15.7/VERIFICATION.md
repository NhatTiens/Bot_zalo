# Kiểm thử G15.7

Mã nền G15.3/G15.4 rc2 có migration hotfix, G15.5, G15.6 và webhook preflight hotfix.

| Kiểm tra | Kết quả |
| --- | --- |
| Node.js 22.22.0 trên Linux, Prisma 7.10.1, build TypeScript | Đạt |
| PostgreSQL 16.16 cục bộ với tutor_app và tutor_migrator | 19 migration thành công. Lần sau không còn migration chờ |
| npm test tại thư mục gốc | 453 đạt, 0 lỗi, 1 bỏ qua do cần Windows DPAPI |
| npm --prefix apps/api test | 18/18 đạt, gồm G15.5, G15.6, G15.7 dùng nhà cung cấp mô phỏng |
| SDK 2.4.0 | Cài lại từ lockfile, khởi tạo kiểu tin nhóm, riêng và tự gửi. Không đăng nhập |
| Chromium, giao diện thử | Tìm không dấu, chọn 2 nhóm, nhận lớp 350k, loại 100k, không báo trùng, dừng và ngắt. Kiểm tra chiều rộng 390px |
| Hiển thị QR | Kiểm tra vẽ và xóa ảnh PNG giả trong trình duyệt. Sự kiện quét, từ chối, hết hạn và phục hồi phiên dùng hàm giả |
| Tích hợp thông báo | Kiểm tra một lần gọi Notification bằng trình duyệt mô phỏng quyền. Chưa kiểm tra thông báo Windows thật |
| Bản vá | Kiểm tra áp dụng trên bản G15.6 sạch và kiểm tra chiều ngược |

## Phần cần xác nhận trên máy Windows của chủ tài khoản

- Chạy launcher PowerShell với Docker Desktop, xác nhận DPAPI trong -TestOnly.
- Thử -Demo trước rồi mới bật -PersonalQR khi chấp nhận rủi ro của thư viện không chính thức.
- Xác nhận đăng nhập thật, danh sách nhóm, lọc đúng tin từ thành viên khác, thông báo, dừng, đăng nhập lại bằng phiên đã lưu và quên phiên. Xem README.md trong thư mục này.
- Thư viện phụ thuộc gián tiếp crypto-js 4.2.0 đã ngừng duy trì. npm audit báo 0 lỗ hổng tại thời điểm kiểm tra gói G15.7. Đây chỉ là bản chạy thử cục bộ.
