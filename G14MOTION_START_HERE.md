# Raveno Motion — Installer Fix 2

Bản cài gộp dành cho G14C.2 Teaching Web Core hoặc Raveno UI Edition, kể cả Motion Hotfix 1 đã cài một phần. Không cần cài Raveno UI riêng nếu đang dùng G14C.2 gốc.

Dừng Customer Web. Giải nén đè các tệp installer và payload vào thư mục gốc dự án, sau đó:

```powershell
node --test scripts/install-g14motion.test.mjs
node scripts/install-g14motion.mjs --diagnose
node scripts/install-g14motion.mjs
node scripts/install-g14motion.mjs --apply
```

Installer Test phải đạt 9/9. Test sử dụng fixture được đóng gói, không đọc tệp FE đang sử dụng. Diagnostic hiển thị G14C2, RAVENO, CURRENT, UNKNOWN hoặc MISSING cùng SHA256 đã chuẩn hóa LF/BOM. CURRENT có nghĩa là nội dung tương đương bản cuối.

Nếu UNKNOWN hoặc MISSING: dừng, không ép ghi đè. Gửi kết quả diagnose và riêng tệp FE bị lỗi để đối chiếu. Không gửi .env, token hoặc database. Nếu MISSING vì chưa cài G14C.2, cần hoàn thành bản Core trước.

Bản gộp thay đổi tối đa app.js, style.css, index.html, manifest.webmanifest. Nếu đã cài Raveno chuẩn, chỉ app.js và style.css cần đổi. Mã animation không đổi so với Motion Hotfix 1. Kiểm tra checksum nghiêm ngặt; sao lưu các tệp thay đổi vào thư mục cùng cấp dự án. Lần cài lại báo count:0. Không đụng tới teaching.js, server.mjs, Flutter hay PostgreSQL. Không chạy lại installer Raveno/G14C.2 cũ sau khi áp dụng.

```powershell
node --test tests/g14c-web.test.mjs tests/g14c2-web.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g14c2.ps1 -LaunchDemo
```

Mở http://127.0.0.1:3083 và Ctrl+F5. Demo sử dụng database thử nghiệm. Chưa kiểm thử trên Windows/Safari tại môi trường đóng gói.
