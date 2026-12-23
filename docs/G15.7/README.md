# G15.7 · Chọn nhóm qua Zalo cá nhân trên Windows

Bản thử nghiệm cục bộ dành cho chủ tài khoản. G15.6 dùng Bot Token vẫn có lệnh riêng. G15.7 dùng thư viện [zca-js 2.4.0](https://github.com/dev-marshmallow/zca-js) không chính thức. Tác giả cảnh báo tài khoản có thể bị hạn chế hoặc khóa. Dịch vụ có thể thay đổi khiến kết nối ngừng hoạt động. Hãy đọc cảnh báo trước khi thử và chỉ chọn nhóm mà bạn có quyền xử lý tin. Không gửi mã QR, tệp phiên, thông tin đăng nhập hoặc tin nhắn thật cho người khác.

## 1. Chuẩn bị

Dùng mã nguồn đã có G15.6 và bản sửa webhook. Mở Docker Desktop ở chế độ Linux containers, Node 22.x từ 22.13, npm, Git và PowerShell. Dừng tiến trình cũ trước khi build. Không mở cổng mạng, không cần OA, token hay quyền quản trị máy. Chạy ở thư mục gốc của dự án.

```powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
node --version
docker compose version
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g157-personal-local.ps1 -TestOnly -SkipInstall
```

Nếu máy chưa cài thư viện của API, bỏ -SkipInstall. Lần đầu, script vẫn cài riêng thư viện G15.7 bằng npm ci từ lockfile. Nếu gặp ENOTEMPTY, dừng các tiến trình Node của dự án đang giữ tệp. Không cần reset Git hoặc xóa tệp .env. Nếu thấy G156_BOT_TOKEN đang tồn tại, dùng cửa sổ PowerShell mới không có biến đó. Dùng -WebPort 3097 -DbPort 55491 nếu cổng 3087 hoặc 55481 đã được sử dụng.

Kết quả cần thấy là **G15.7 SYNTHETIC PASS (no live login)**. Bài này kiểm tra khôi phục và xóa phiên DPAPI bằng dữ liệu giả, lọc nhóm, quyền chủ tài khoản, cảnh báo trùng, dừng Worker và khóa toàn cục.

## 2. Chạy thử trên Dashboard

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g157-personal-local.ps1 -Demo -SkipInstall
```

1. Chờ LOCAL READY. Mở địa chỉ Web trong PowerShell, mặc định http://127.0.0.1:3087. Dùng Temporary email và Temporary password của đúng lần chạy này.
2. Vào **Kết nối nguồn tin → Mở danh sách mẫu**. Gõ “toan”, chọn nhóm Toán. Xóa từ khóa rồi chọn thêm một nhóm. Bấm **Bắt đầu theo dõi**. Số nhóm đang theo dõi phải là 2.
3. Chọn **Bật báo trên máy** nếu muốn dùng thông báo của trình duyệt. Chỉ cấp quyền cho trang cục bộ do bạn khởi động.
4. Bấm **Thử lớp 350k**, đợi BH157 xuất hiện, bấm **Thử lớp 100k**, rồi thử lại 350k. Mong đợi 1 lớp phù hợp, 1 tin trùng. Lịch sử Bot có BH157 và BH158. Thông báo có một mục mới.
5. Bấm **Dừng theo dõi**. Nút tạo tin mẫu biến mất. Bấm **Ngắt kết nối** và nhấn Ctrl+C ở cửa sổ PowerShell.

## 3. Đăng nhập và chọn nhóm

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g157-personal-local.ps1 -PersonalQR -RememberSession -SkipInstall
```

1. Dùng thông tin đăng nhập tạm mới để vào trang Web. Vào **Kết nối nguồn tin → Zalo cá nhân → Tạo mã QR**. Chỉ quét mã tạo trên máy của bạn. Kiểm tra yêu cầu trên điện thoại trước khi xác nhận. Nếu thiết bị lạ hoặc mã đã hết hạn, hủy đăng nhập.
2. Khi tải xong, tìm tên nhóm có dấu hoặc không dấu. Sáu ký tự bên cạnh giúp phân biệt các nhóm trùng tên. Chọn 1 đến 60 nhóm, nên bắt đầu với một nhóm thử do bạn quản lý. Bấm **Bắt đầu theo dõi**. Chờ **Đang theo dõi**. Không cần thêm một Bot hoặc gắn thẻ.
3. Mặc định của bản thử là SV nam có 2 năm kinh nghiệm, Toán 11 online, tối thiểu 200.000đ/buổi. Hãy thử mẫu bên dưới với cấu hình này trước. Chỉnh mục **Bot & bộ lọc** và **Lịch dạy** theo nhu cầu sau đó. Giữ nguyên ID nguồn/nhóm đã chọn, để ID người gửi trống bằng dấu trừ. Dữ liệu lịch từ G15.6 không tự chuyển sang.
4. Nhờ một thành viên khác đã đồng ý gửi một tin văn bản mới vào nhóm thử sau khi thấy trạng thái đang theo dõi. Tin do tài khoản đã quét QR gửi sẽ bị bỏ qua.

```text
BH157. Toán 11
Online
Yêu cầu: SV nam KN
Lịch: 2b/tuần 90p/b, T2,4 tối 7h30
HP: 350k/b
Phí: 0%
```

5. Với lịch trống và bộ lọc mẫu, BH157 phải hiện trong thẻ Zalo cá nhân, Lịch sử Bot có MATCHED và mục Thông báo có kết quả. Đổi mã thành BH158 và học phí thành 100k/b. Lớp này không được báo phù hợp. Tin thiếu thông tin có thể được xếp REVIEW trong lịch sử và hộp thông báo.
6. Để kiểm tra phạm vi, gửi tin mẫu mới vào nhóm thử khác chưa chọn hoặc nhắn riêng từ tài khoản thử. Không phát sinh quyết định. Bỏ chọn một nhóm và bấm **Cập nhật nhóm** để thay danh sách. Nút **Bỏ chọn hết** chỉ sửa lựa chọn trên màn hình. Để dừng ngay, dùng **Dừng theo dõi**. Kiểm tra bằng tin có mã mới.
7. Khi chạy lại với -RememberSession, vào **Dùng phiên đã lưu**, kiểm tra nhóm còn tham gia rồi bấm **Bắt đầu theo dõi**. Nếu phiên hết hạn hoặc không khôi phục được, quét QR lại. Nếu nhóm mới chưa hiện, ngắt rồi kết nối lại để tải danh sách. Không mở đồng thời nhiều phiên dùng chung tài khoản nếu bị mất kết nối.

## 4. Phạm vi và cách dừng

- Chỉ theo dõi văn bản mới khi kết nối hoạt động. Không tải lịch sử, không phân tích ảnh, không tự gửi hay tự nhận lớp. SDK đăng nhập toàn tài khoản và có thể nhận cả sự kiện ngoài phạm vi. Bộ lọc bỏ chúng trong tiến trình riêng trước khi chuyển văn bản cho API cục bộ. Không có quyền đăng nhập giới hạn ở một vài nhóm.
- Bật báo trên máy chỉ có tác dụng khi vẫn mở mục Kết nối nguồn tin và trình duyệt còn cho phép. Trang kiểm tra khoảng 2 giây một lần, có thể chậm khi chạy nền. Bảng hiển thị tối đa 25 kết quả phù hợp gần nhất. Không push iPhone. Dùng Tải lại để cập nhật các bảng tĩnh.
- Đóng tab hoặc đăng xuất Dashboard không tự dừng dịch vụ. Dừng theo dõi chặn tin mới và hủy tin chưa xử lý, Ngắt kết nối kết thúc tiến trình Zalo. Muốn dừng xử lý chung, vào Bot & bộ lọc và chọn Dừng Worker. Đóng PowerShell bằng Ctrl+C sau khi ngắt.
- Với -RememberSession, ứng dụng mã hóa phiên và mã nhóm đã chọn bằng DPAPI CurrentUser tại %LOCALAPPDATA%\AutoTutor\G157\personal-v1.bin. Không dùng tùy chọn này trên máy dùng chung. Bỏ cờ để chỉ dùng phiên mới trong RAM. **Quên phiên trên máy** xóa bản lưu cục bộ. Kiểm tra và thu hồi thiết bị đăng nhập trong Zalo nếu cần. Xóa cục bộ không thu hồi phiên phía nhà cung cấp.
- Mỗi lần chạy tạo một cơ sở dữ liệu thử riêng và xóa volume của lần chạy khi thoát bình thường. Lịch, bộ lọc, lịch sử và mật khẩu Dashboard thay đổi hoặc mất khi dừng. Phiên và lựa chọn lưu trên Windows nằm ngoài cơ sở dữ liệu. Bảng công việc chỉ lưu kết quả cùng mã băm, không giữ nguyên văn tin nhắn.
- Có thể bỏ sót tin khi mất mạng, đồng hồ sai, máy ngủ, quá 100 tin đang chờ hoặc chạm giới hạn 1.000 bản ghi của bản thử. Không có chức năng bù tin cũ. Không triển khai qua tunnel, VPS hoặc môi trường sản xuất.
