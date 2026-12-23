# BOT ZALO · G15.8 · Cập nhật và nghiệm thu trên Windows

Bản này áp dụng lên G15.7 Personal QR đã có bản sửa webhook G15.6. Giữ nguyên script cũ. Sử dụng script G15.8 cho mọi lần chạy cần lưu dữ liệu.

## A. Trước khi cập nhật

1. Nếu G15.7 còn chạy, hãy xuất hoặc ghi lại bộ lọc, lịch và dữ liệu quan trọng trước khi dừng. G15.7 xóa database thử khi thoát. G15.8 khởi tạo database riêng và không tự nhập dữ liệu G15.7. Không thể lấy lại một volume đã xóa bằng bản vá này.
2. Sau khi lưu xong, nhấn Ctrl+C trong cửa sổ cũ. Đợi PowerShell trả về dấu nhắc. Mở Docker Desktop ở chế độ Linux containers.
3. Tải tệp patch G15.8 về Downloads. Mở Windows PowerShell bằng tài khoản Windows bạn sẽ dùng lâu dài. Không cần chạy với quyền quản trị.
4. Các lệnh dưới đây giả định thư mục dự án là D:\Projects\zalo-auto-tutor-platform. Cần Node.js 22.x từ 22.13, npm, Git, Docker Desktop và Docker Compose hỗ trợ up --wait.

```powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
node --version
docker compose version
docker info --format '{{.OSType}}'
git status --short
Test-Path .\scripts\start-g157-personal-local.ps1
```

Kết quả cuối cần là True và Docker trả về linux. Các file đã sửa hoặc chưa commit từ G15.7 vẫn có thể tồn tại. Không dùng git reset --hard hoặc git clean.

## B. Áp dụng bản vá một lần

```powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$patch = Get-ChildItem -LiteralPath "$HOME\Downloads" -File -Filter '*G158*Persistence*.patch' |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (!$patch) { throw 'Khong tim thay patch G15.8 trong Downloads' }
if (Test-Path .\scripts\start-g158-local.ps1) { throw 'Da co script G15.8. Kiem tra phien ban truoc khi ap dung lai.' }
git apply --check -- "$($patch.FullName)"
if ($LASTEXITCODE -ne 0) { throw 'Patch khong khop. Dung lai va giu nguyen code hien tai.' }
git apply -- "$($patch.FullName)"
if ($LASTEXITCODE -ne 0) { throw 'Cap nhat that bai' }
Test-Path .\scripts\start-g158-local.ps1
```

Nếu True, tiếp tục. Khi có lỗi patch does not apply, kiểm tra đúng thư mục, G15.6 hotfix và G15.7. Không áp dụng từng hunk bằng --reject. Không chạy lại bản vá đã áp dụng.

## C. Kiểm thử tự động

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
```

- Script sẽ cài phần còn thiếu khi cần. Nếu thiếu thư viện, dừng tiến trình Node của dự án rồi chạy lại lệnh không có -SkipInstall.
- TestOnly dùng dữ liệu mô phỏng, khóa thử, volume riêng và cổng database 55482. Không đăng nhập Zalo. Chỉ volume do chính bài thử tạo mới được dọn sau test.
- Kết quả cuối phải là **G15.8 PERSISTENCE TEST PASS (isolated, no Zalo login)**. Nếu chưa thấy, kiểm tra lỗi đầu tiên trước khi chạy dữ liệu thật.
- Script kiểm tra đăng nhập lại, lịch, dữ liệu liên hệ thử đã mã hóa, nhóm, bộ lọc, thông báo, dừng Worker, khôi phục, từ chối bản sao lỗi, đổi mật khẩu, quay lại volume cũ và xử lý qua 1.000 bản ghi.

## D. Thử thủ công bằng Demo

### D1. Tạo tài khoản và dữ liệu mẫu

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
```

1. Nhập hai lần mật khẩu Dashboard mới dài 12–128 ký tự. Không dùng mật khẩu Zalo. Chỉ lần khởi tạo hồ sơ này mới cần đặt mật khẩu.
2. Chờ **G15.8 DEMO READY**. Mở http://127.0.0.1:3088 và đăng nhập bằng owner@autotutor.local cùng mật khẩu vừa đặt. Giữ cửa sổ PowerShell mở.
3. Vào **Bot & bộ lọc**. Đổi **Tối thiểu/buổi** thành 270000. Giữ các giá trị khác mặc định, nhấn **Lưu bộ lọc** và xác nhận.
4. Vào **Lịch dạy → Lịch bận**. Tạo khoảng từ ngày mai tới trước ngày thứ tám kể từ hôm nay. Đặt Thứ ISO là 1,3, thời gian 13:00–14:00, ghi chú G158-TEST. Nhấn **Thêm lịch bận** và xác nhận. Khung giờ này tránh trùng lớp mẫu buổi tối.
5. Vào **Kết nối nguồn tin → Mở danh sách mẫu**. Chọn hai nhóm đầu tiên, nhấn **Bắt đầu theo dõi**.
6. Nhấn **Thử lớp 350k**, chờ BH157 xuất hiện. Nhấn **Thử lớp 100k**, đợi xử lý xong, rồi nhấn lại **Thử lớp 350k**. Trên Demo mới, cần 1 lớp phù hợp và 1 tin trùng. Trong **Lịch sử Bot**, BH157 là MATCHED, BH158 bị loại. Trong **Thông báo** có một kết quả phù hợp.
7. Vào **Kết nối nguồn tin → Sao lưu ngay**. Đợi tên tệp bắt đầu bằng manual- hiện ra. Bản lưu này được dùng cho D3. Nếu Demo từng có dữ liệu, lớp mẫu cũ có thể được nhận diện là trùng ngay lần đầu.
8. Vào **Bot & bộ lọc**, đổi mức tối thiểu thành 333000, lưu rồi bấm **Dừng Worker** và xác nhận. Nhấn Ctrl+C trong PowerShell để thoát bình thường.

### D2. Mở lại

Chạy lại lệnh ở D1. Phải đăng nhập được với mật khẩu cũ và không bị yêu cầu tạo tài khoản mới. Kiểm tra mức 333000, lịch G158-TEST, lịch sử và thông báo cũ. Worker vẫn tắt. Vào Kết nối nguồn tin, mở danh sách mẫu. Hai nhóm còn được đánh dấu. Hệ thống chờ bạn xác nhận theo dõi. Các bộ đếm phiên và thẻ lớp gần nhất có thể về 0. Lịch sử Bot và Thông báo là nơi kiểm tra dữ liệu đã lưu.

Nhấn Ctrl+C, chờ cửa sổ lệnh trở lại. Đóng tab đơn thuần không dừng dịch vụ.

### D3. Kiểm tra và khôi phục bản Demo

Chỉ thử trên Demo. Lệnh dưới đây chọn bản lưu thủ công gần nhất. Kiểm tra đúng tên đã ghi ở D1 trước khi khôi phục.

```powershell
$g = '.\scripts\start-g158-local.ps1'
$folder = "$env:LOCALAPPDATA\AutoTutor\G158\DEMO\backups"
$b = Get-ChildItem -LiteralPath $folder -File -Filter 'manual-*.zatbak' |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (!$b) { throw 'Chua co ban sao luu thu cong' }
$b.FullName
powershell -NoProfile -ExecutionPolicy Bypass -File $g -Demo -Verify "$($b.FullName)"
```

Nếu thấy **BACKUP AUTHENTICATED**, chạy tiếp. Verify xác thực tệp. Restore mới thực sự nạp dữ liệu và kiểm tra database.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File $g -Demo -Restore "$($b.FullName)" -SkipInstall
if ($LASTEXITCODE -ne 0) { throw 'Restore failed' }
powershell -NoProfile -ExecutionPolicy Bypass -File $g -Demo -SkipInstall
```

Mong đợi RESTORE PASS, sau đó DEMO READY. Đăng nhập lại bằng mật khẩu tại thời điểm sao lưu. Kiểm tra mức **270000**, lịch G158-TEST, hai nhóm và lịch sử. Worker phải tắt dù lúc sao lưu đang bật. Đăng nhập cũ bị thu hồi và tác vụ gửi đang chờ không được chạy lại. Chưa bật Worker trong bước này.

### D4. Quay lại dữ liệu trước khôi phục

Nhấn Ctrl+C rồi chạy trong thư mục dự án.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -Rollback -SkipInstall
if ($LASTEXITCODE -ne 0) { throw 'Rollback failed' }
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
```

Mong đợi ROLLBACK PASS và mức **333000**. Worker vẫn tắt. Rollback chuyển giữa hai volume gần nhất, không gộp các thay đổi. Dừng Demo bằng Ctrl+C.

## E. Chạy Zalo cá nhân

Kết nối dùng thư viện không chính thức zca-js như G15.7. Có rủi ro tài khoản bị hạn chế. Chỉ dùng tài khoản của bạn và nhóm được phép xử lý. Không công khai Dashboard, QR, khóa, tệp phiên hoặc dữ liệu nhóm.

```powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -SkipInstall
```

1. Lần đầu đặt mật khẩu cho hồ sơ PERSONAL. Demo và Personal có dữ liệu, khóa khôi phục và mật khẩu độc lập dù dùng chung tên đăng nhập.
2. Khi thấy **G15.8 PERSONAL QR READY**, mở http://127.0.0.1:3088. Đăng nhập bằng owner@autotutor.local và mật khẩu PERSONAL. Kiểm tra dòng **Dữ liệu cá nhân trên máy**.
3. Vào **Kết nối nguồn tin**. Chọn **Dùng phiên đã lưu** nếu còn phiên G15.7 hợp lệ. Nếu không, chọn **Tạo mã QR**, quét bằng điện thoại của bạn và xác nhận đúng thiết bị. Chỉ các nhóm còn thuộc tài khoản được chọn lại.
4. Cấu hình bộ lọc và lịch dạy thực tế. Nhóm được chọn ở giao diện nguồn tin. Không nhập tên nhóm vào ô ID nguồn. Bấm **Bắt đầu theo dõi**, sau đó **Bật báo trên máy**. Nếu Worker tắt, kiểm tra dữ liệu rồi vào Bot & bộ lọc để bật Worker trước.
5. Để kiểm tra bằng bộ lọc mặc định, dùng nhóm thử có sự đồng ý, lịch trống ở khung giờ dưới đây và nhờ thành viên khác gửi văn bản sau khi đã thấy Đang theo dõi. Đổi mã lớp nếu từng dùng mẫu này.

```text
BH15801. Toán 11
Online
Yêu cầu: SV nam KN
Lịch: 2b/tuần 90p/b, T2,4 tối 7h30
HP: 350k/b
Phí: 0%
```

6. Kiểm tra lớp trong Lịch sử Bot và Thông báo. Tin tự gửi, tin riêng, nhóm chưa chọn phải bị bỏ qua. Tin lặp không tạo cảnh báo mới. Thử **Dừng theo dõi**, sau đó **Ngắt kết nối**. Tạo bản sao thủ công.
7. Dừng bằng Ctrl+C, chờ thoát rồi chạy lại đúng lệnh mục E. Xác nhận mật khẩu, lịch, bộ lọc, nhóm và lịch sử còn nguyên. Nhấn lại **Bắt đầu theo dõi** khi sẵn sàng. Để nhận thông báo trên máy hãy giữ trang Kết nối nguồn tin mở. Chưa có push iPhone.
8. Đây cũng là lệnh chạy hằng ngày. Bỏ -RememberSession nếu không muốn lưu phiên Zalo mới. Tùy chọn này không thay đổi việc lưu dữ liệu Dashboard. Quên phiên trên máy chỉ xóa phiên Zalo lưu tại máy.

## F. Sao lưu định kỳ và cứu dữ liệu

- Dữ liệu nghiệp vụ nằm trong Docker volume riêng, không nằm trong file patch. Hồ sơ mã hóa bằng Windows DPAPI CurrentUser và bản sao lưu nằm tại %LOCALAPPDATA%\AutoTutor\G158\PERSONAL hoặc DEMO. Phiên Zalo dùng kho riêng của G15.7, không có trong tệp sao lưu.
- Bản sao tự tạo khi bắt đầu nếu chưa có bản hợp lệ, mỗi 6 giờ, trước migration còn thiếu và khi thoát bình thường. Giữ 14 bản tự động gần nhất của hồ sơ. Không tự xóa bản manual. Tệp dùng AES-256-GCM và có giới hạn 64 MiB cho dữ liệu pg_dump nén. Nếu thấy báo lỗi sao lưu, kiểm tra dung lượng và tạo lại bản thủ công.
- Để có thể khôi phục khi mất máy, lưu một tệp .zatbak ra thiết bị khác và lưu riêng khóa khôi phục 64 ký tự trong trình quản lý mật khẩu. Mỗi chế độ có một khóa riêng. Không chia sẻ khóa hoặc ảnh màn hình chứa khóa. Không gửi khóa vào chat.
- Khi ứng dụng đang mở, dùng **Sao lưu ngay**. Các lệnh quản trị sau chạy riêng từng lệnh sau khi dừng ứng dụng. Khóa chỉ hiển thị khi bạn chủ động chạy ShowRecoveryKey, trong cửa sổ riêng tư không ghi màn hình.

```powershell
$g = '.\scripts\start-g158-local.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $g -PersonalQR -Status
powershell -NoProfile -ExecutionPolicy Bypass -File $g -PersonalQR -Backup -SkipInstall
powershell -NoProfile -ExecutionPolicy Bypass -File $g -PersonalQR -ShowRecoveryKey
```

Khi chuyển sang máy Windows mới, cài dự án cùng phiên bản, chọn đúng chế độ và chạy -Restore trước khi tạo hồ sơ mới. Với máy mới, thay đường dẫn mẫu bằng tệp của chính bạn. Nhập khóa khi máy hỏi, không đưa khóa vào lệnh. Chỉ dùng bản sao do bạn tạo.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -Restore "D:\Backup\ban-cua-toi.zatbak"
```

Sau khi khôi phục, mở lại theo mục E. Kiểm tra thông tin và bật lại Worker khi sẵn sàng. Nếu hồ sơ hiện có không đúng khóa, không xóa profile.bin hoặc volume. Giữ bản gốc và thử khôi phục ở tài khoản Windows có hồ sơ mới trống. Nếu thiếu khóa và đã mất hồ sơ DPAPI, tệp sao lưu riêng lẻ sẽ không đủ để giải mã.

Để đổi mật khẩu cục bộ khi quên, dừng ứng dụng và chạy lệnh sau dưới đúng người dùng Windows cũ. Thao tác tạo bản sao thủ công, đặt mật khẩu mới, thu hồi các phiên Dashboard và tắt Worker.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -ResetPassword -SkipInstall
```

## G. Xử lý nhanh

| Hiện tượng | Kiểm tra |
| --- | --- |
| ENOTEMPTY hoặc tệp Prisma bị khóa | Dừng tiến trình dự án cũ trước khi build. Dùng -SkipInstall nếu đã cài đủ. |
| Profile in use | Dừng cửa sổ đang chạy đúng chế độ. Dùng nút Sao lưu ngay trên Web nếu không muốn dừng. |
| Port in use | Dùng -WebPort 3098 -DbPort 55492 và mở đúng Web in ra. |
| MISSING_VOLUME_RESTORE_REQUIRED | Kiểm tra đúng Docker context, volume và hồ sơ. Khôi phục từ bản sao nếu cần. Không tạo volume rỗng thay thế. |
| PROFILE_LOCKED_OR_CORRUPT | Kiểm tra người dùng Windows. Giữ nguyên file và bản sao. |
| BACKUP_DAMAGED_WRONG_PROFILE_OR_KEY | Kiểm tra DEMO hay PERSONAL, khóa, nguồn và tình trạng tệp. |
| Quét QR lại sau khi mở máy | Phiên có thể hết hạn. Kiểm tra -RememberSession. Dữ liệu Dashboard vẫn tách riêng. |
| Không nhận lớp sau khôi phục | Bật Worker nếu đã xem lại dữ liệu. Kiểm tra Bot, nguồn tin, nhóm, lịch và bộ lọc rồi bấm Bắt đầu theo dõi. |

Không dùng docker volume prune hoặc thao tác xóa volume khi chưa có bản sao có thể khôi phục. Giữ máy và Docker Desktop hoạt động trong lúc theo dõi. Bản G15.8 phục vụ sử dụng cục bộ.
