# G14C.2 Raveno + Flow Visual Update
Yêu cầu: đã cài G14C.2 Teaching Web Core. Có thể cập nhật trực tiếp từ G14C.2 core, Raveno UI hoặc Motion Hotfix/Fix2 đã cài; chỉ bốn file FE được thay đổi. Installer xác nhận SHA256, chuẩn hóa CRLF/BOM cho nền, sao lưu ngoài thư mục dự án, từ chối mã cục bộ chưa biết. Không chạy lại installer UI cũ sau khi áp dụng.

Dừng web (Ctrl+C), giải nén gói vào D:\Projects\zalo-auto-tutor-platform. Chạy:

```powershell
node --test scripts/install-g14visual.test.mjs
node scripts/install-g14visual.mjs --diagnose
node scripts/install-g14visual.mjs
node scripts/install-g14visual.mjs --apply
node --test tests/g14c-web.test.mjs tests/g14c2-web.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14c2.ps1 -LaunchDemo
```

Mở http://127.0.0.1:3083, Ctrl+F5. Login Flow cyan riêng; dashboard sáng mặc định, còn Dark và Navy. Dùng tài khoản thử nghiệm trong console, không chia sẻ mật khẩu. Google/Apple, remember-me, quên mật khẩu và đăng ký chưa được bổ sung; không đưa nút giả. Mã mẫu Flow xác thực giả lập; bản này dùng auth/login hiện có, không sao chép script bên thứ ba. Không có dependency, migration, APK mới.

Thẻ tổng quan và thanh so sánh dùng đúng ba số liệu cùng kỳ từ API hiện có. Không dựng biểu đồ lịch sử giả. Giữ nguyên motion, teaching.js và server.mjs; không thay đổi endpoint hay công thức nghiệp vụ. Browser test Chromium với API giả lập, không xác nhận Safari, backend thật hoặc môi trường production. Nếu UNKNOWN, dừng và gửi kết quả --diagnose (không gửi token/mật khẩu). Không ép ghi đè.
