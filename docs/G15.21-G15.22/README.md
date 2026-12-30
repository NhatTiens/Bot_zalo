# BOT ZALO · G15.21 và G15.22

**Hướng dẫn cập nhật từ G15.20 trên Windows · 28/12/2026**

Dùng gói ZIP nếu bản G15.18–G15.20 đã cài được đến P03. Q01–Q03 dành cho cập nhật. Q04–Q11 dùng Demo. Q12 dành cho hồ sơ thật sau khi bạn đã kiểm tra kết quả Demo. Bạn có thể dùng tính năng mới mà không cần tạo OA, lấy Bot Token hay mua dịch vụ AI.

| Giai đoạn | Mở trên Dashboard máy tính | Kết quả chính |
| --- | --- | --- |
| G15.21 | **Cảnh báo rủi ro** | Đọc lý do từng điểm, tìm mã lớp và xem cảnh báo khi đăng ký nhanh. Mẫu thử chỉ có trong Demo. |
| G15.22 | **Thống kê săn lớp** | Xem xu hướng, tỷ lệ đăng ký và nhận lớp, nguồn, giờ ghi nhận, thu nhập và tải Excel. |

Chương trình phân tích cục bộ. Điểm cảnh báo dùng quy tắc tiếng Việt và thống kê giá từ lịch sử riêng. Điểm giúp bạn chọn thông tin cần xác minh. Mức 100/100 cũng không phải kết luận lừa đảo. Luôn giữ bí mật mã OTP, QR đăng nhập, khóa khôi phục và dữ liệu phiên.

## Q01 · Dừng và sao lưu trước khi nâng cấp

1. Tải **BOT-ZALO-G1521-G1522.zip** về Downloads. Giữ nguyên tên tệp. Nếu tải thêm bản PATCH rời, chỉ dùng ZIP trong quy trình này.
2. Mở Docker Desktop, đợi động cơ Docker chạy ở chế độ Linux containers. Đăng nhập đúng tài khoản Windows đã dùng cho G15.20. Dùng Git và Node 22.x từ 22.13.
3. Tạm dừng theo dõi. Dừng các cửa sổ chạy tay bằng Ctrl+C, đợi tắt hẳn. Dừng riêng cửa sổ chia sẻ truy cập điện thoại của dự án nếu có. Nếu đã bật trình chạy nền G15.12, dừng nó bằng dòng sau trong PowerShell.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
~~~

4. Kiểm tra thư mục và công cụ. Lưu một bản sao mã nguồn hiện tại nếu có chỉnh sửa riêng, gồm cả tệp chưa được Git theo dõi.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
git status --short
node -v
docker info --format '{{.OSType}}'
docker compose version
Test-Path .\tests\g1520-optimizer.test.mjs
Test-Path .\apps\api\src\bot\planning.service.ts
~~~

Cần thấy **linux**, phiên bản Docker Compose và hai dòng **True**. Các mục M và ?? có thể xuất phát từ bản vá cũ. Không dùng git reset --hard, git clean, xóa volume hoặc xóa hồ sơ để dọn các dòng này.

5. Chạy sao lưu từng chế độ đã khởi tạo. Kiểm tra từng lệnh kết thúc thành công trước khi tiếp tục.

~~~powershell
foreach ($mode in 'DEMO','PERSONAL') {
    $profilePath = Join-Path $env:LOCALAPPDATA "AutoTutor\G158\$mode\profile.bin"
    if (Test-Path -LiteralPath $profilePath) {
        $modeFlag = if ($mode -eq 'PERSONAL') { '-PersonalQR' } else { '-Demo' }
        powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 $modeFlag -Backup -SkipInstall
        if ($LASTEXITCODE -ne 0) { throw "Backup failed - $mode" }
    }
}
~~~

**Đạt** khi từng hồ sơ đã dùng có bản sao đã xác minh. Nếu đã dùng hồ sơ mà vòng lặp không in gì, kiểm tra tài khoản Windows và đường dẫn hồ sơ. Giữ tệp .zatbak và khóa khôi phục riêng. Bảo quản riêng cả mã nguồn cũ. Dữ liệu thật và Demo thuộc hai hồ sơ khác nhau.

## Q02 · Giải nén và kiểm tra bản vá

Mở PowerShell trong thư mục dự án và dán nguyên khối sau.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1521-G1522.zip'
if (-not (Test-Path -LiteralPath $zip -PathType Leaf)) { throw 'ZIP not found in Downloads' }
$out = Join-Path $env:TEMP ('BOT-ZALO-G1521-G1522-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
$update = Join-Path $out 'Update-G1521-G1522.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD" -CheckOnly
if ($LASTEXITCODE -ne 0) { throw 'Preflight failed' }
~~~

**Đạt** khi thấy **G15.21-G15.22 CHECK OK** hoặc **ALREADY INSTALLED**. Kiểm tra này đối chiếu mã SHA-256 của bản vá, khóa tiến trình và ngữ cảnh thay đổi trên các tệp. Chưa sửa mã ở bước này. Giữ nguyên cửa sổ cho Q03.

## Q03 · Cài và chạy kiểm thử cách ly

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD"
if ($LASTEXITCODE -ne 0) { throw 'Read the first error in the log' }
~~~

Không cần đăng nhập Zalo. Bộ cài chạy -TestOnly -SkipInstall, tạo lại Prisma Client, biên dịch và kiểm thử trên cơ sở dữ liệu Demo tách biệt. Không thêm gói npm mới. Lần đầu có thể cần Internet để lấy lại phụ thuộc cũ nếu thiếu.

**Đạt** khi có UPDATE OK hoặc ALREADY INSTALLED, bộ kiểm thử 230 bài không có lỗi và cuối quá trình hiện đủ các dòng sau. Trên Windows, kiểm tra cả hai bài DPAPI được chạy.

~~~text
G15.21 + G15.22 RISK, DUPLICATES, MOBILE, ANALYTICS, XLSX, RLS AND RESTART PASS
G15.21 + G15.22 TEST PASS (isolated Demo)
G15.21-G15.22 UPDATE AND TESTS PASS
~~~

Nếu có UPDATE OK rồi dừng do Docker, mã đã được áp dụng. Mở lại Docker Desktop, kiểm tra docker info rồi chỉ chạy lại phần kiểm thử. Khi chạy riêng sẽ kết thúc ở dòng TEST PASS (isolated Demo).

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

Có thể chạy riêng 17 bài mới khi chẩn đoán. Phần này chưa kiểm tra nâng cấp cơ sở dữ liệu, lưu phiên, giao diện hoặc kết nối.

~~~powershell
node --experimental-strip-types --test .\tests\g1521-safety.test.mjs .\tests\g1522-analytics.test.mjs
~~~

## Q04 · Mở Demo và chuẩn bị bộ lọc

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Chờ **G15.22 DEMO READY**. Giữ PowerShell mở và vào [Dashboard PC](http://127.0.0.1:3088) hoặc địa chỉ hiển thị. Đăng nhập **owner@autotutor.local** bằng mật khẩu của Demo. Nếu chương trình yêu cầu tạo mới dù đã có hồ sơ, dừng và kiểm tra tài khoản Windows.
2. Kiểm tra thanh bên có **Cảnh báo rủi ro** và **Thống kê săn lớp**. Nhấn Ctrl+F5 nếu còn thấy giao diện cũ.
3. Ghi lại cấu hình cũ trước khi đổi. Trong Demo, bật Worker và Bot. Chọn bộ lọc cơ bản môn Toán, lớp 11, SV nam, 2 năm kinh nghiệm, ONLINE, ít nhất 250.000 đồng mỗi buổi. Tạm tắt các ngưỡng khác, hồ sơ nâng cao và giới hạn người gửi. Không dùng nguồn mẫu đã chặn. Giữ trống thứ Ba và thứ Năm 19h30–21h trong bốn tuần tới nếu muốn thử giữ lịch.
4. Trong **Kết nối nguồn tin → Mở danh sách mẫu**, chọn một nhóm Demo và **Bắt đầu theo dõi**. Dùng nhóm đã chọn xuyên suốt bài thử.
5. Mở **Thống kê săn lớp** với khoảng 28 ngày, ghi lại số tin, lớp theo môn, lớp phù hợp, hồ sơ mới, tiềm năng và thực thu sau chi. Dùng chênh lệch để đối chiếu khi đã có dữ liệu cũ.

**Đạt** khi xem được cả hai trang dù chưa có lớp nào. Báo cáo trống sẽ hiển thị 0 và dấu gạch ngang ở tỷ lệ chưa có mẫu.

## Q05 · Phân tích thử trước khi lưu

Mở **Phân tích tin**, giữ nguyên nguồn được phép, dán nguyên đoạn mẫu rồi bấm **Phân tích**. Chỉ dùng ví dụ này trong Dashboard.

~~~text
Trung tâm: Sao Mai
QZ2101. Toán 11 online
SV nam
T3,5 19h30-21h
HP 420k/b
Phí 0%
Liên hệ: chuyển khoản trước để giữ chỗ. Gửi mã OTP
~~~

1. Tìm **Rủi ro · Cao · 100/100** và hai lý do liên quan chuyển tiền trước và yêu cầu OTP. Điểm gốc cộng lại vượt 100 sẽ được giới hạn ở 100.
2. Thay dòng cuối bằng “Liên hệ: Không cần đặt cọc. Không gửi mã OTP.” rồi phân tích lại. Hai cảnh báo nội dung trên phải biến mất. Nếu còn cảnh báo, xem các lý do về giá, đánh giá nguồn và lịch sử cùng mã.
3. Dùng lại đoạn ban đầu, thêm một lớp khác có mã riêng phía sau. Thử đối chiếu để thấy yêu cầu OTP của lớp thứ nhất không tự gán sang lớp thứ hai.

~~~text
QZ2102. Toán 11 online
SV nam
T4,6 19h30-21h
HP 300k/b
Phí 0%
~~~

**Đạt** khi từng lớp có kết quả riêng. Mở lại thống kê, việc phân tích thử không tăng số lớp, tin hay hồ sơ. Một lớp có thể vừa phù hợp bộ lọc vừa có rủi ro cao.

## Q06 · Thêm ba mẫu và kiểm tra chống trùng

1. Mở **Cảnh báo rủi ro → Thêm 3 ví dụ rủi ro**, đọc hộp xác nhận rồi đồng ý. Nút này chỉ có trên PC ở chế độ Demo. Chương trình lưu ba lớp giả lập, không phát tin lên Zalo.
2. Gõ **QZ22** ở ô **Tìm mã lớp**. Chọn **Điểm cao trước** rồi lần lượt chọn từng mức rủi ro. Với nguồn trung lập, không có biến thể cùng mã và đơn giá bình thường, bạn sẽ thấy các kết quả sau.

| Mã | Dấu hiệu chính | Điểm dự kiến | Mức |
| --- | --- | ---: | --- |
| QZ2203 | Chuyển trước để giữ chỗ và yêu cầu OTP | 100 | Cao |
| QZ2202 | Yêu cầu đặt cọc 100k | 35 | Cần kiểm tra |
| QZ2201 | Nói rõ không cần đặt cọc | 0 | Thấp |

3. Bấm **Thêm 3 ví dụ rủi ro** lần thứ hai khi vẫn dùng cùng cấu hình và nhóm. Thông báo phải cho biết đã lưu **0 kết quả mới**.
4. Mở **Lịch sử Bot**, tìm các mã trên. Kiểm tra điểm và lý do. Trang cảnh báo chỉ liệt kê 100 kết quả mới nhất. Dùng lịch sử khi cần xem lớp cũ hơn.

**Đạt** khi cả ba mã hiện đúng tín hiệu và không phát sinh bản sao. Dữ liệu có sẵn, đánh giá nguồn hoặc điều kiện khác có thể làm thay đổi điểm. Riêng tin cũ thiếu cờ nội dung có thể hiện **Chưa rõ**. Hệ thống giữ nguyên kết quả cũ, không suy diễn rằng đó là tin an toàn.

## Q07 · Đối chiếu số liệu và tiền tiềm năng

1. Vào **Thống kê săn lớp**, chọn **28 ngày qua** và **Ngày** rồi bấm **Xem báo cáo**.
2. Nếu ba lớp mới đều phù hợp và chỉ có hoạt động Q05–Q06, so sánh với Q04 theo bảng dưới đây.

| Chỉ tiêu | Thay đổi dự kiến | Giải thích |
| --- | ---: | --- |
| Tin đã xử lý | 0 | Ba mẫu được ghi trực tiếp vào lịch sử Demo. |
| Lớp theo môn | +3 | Mỗi lớp có một môn. Lần bấm thứ hai không cộng thêm. |
| Phù hợp | +3 | Chỉ khi cả ba đều qua bộ lọc và lịch. |
| Hồ sơ mới, đã nhận | 0 | Chưa đăng ký hay ghi nhận kết quả. |
| Tiềm năng 28 ngày | +7.200.000 đ | 3 lớp × 300.000 đ × 2 buổi/tuần × 4 tuần, phí 0%. |
| Thực thu sau chi | 0 | Chưa ghi thu, hoàn hay chi. |

3. Ba lớp này có cùng giờ dạy. Tiềm năng cộng từng lớp riêng, kể cả lớp có cảnh báo. Vào **Tối ưu lịch** để xem tổ hợp có thể nhận. Nếu chỉ chọn ba mẫu và lịch trống, có thể dạy tối đa một trong ba lớp trùng giờ.
4. Nếu đã dùng bộ mẫu cũ PL201–PL203, riêng ba lớp đó có thể đóng góp 8.960.000 đ khi đều phù hợp. Phương án có thể dạy PL202 và PL203 là 5.920.000 đ trước chi phí khác. Hai chỉ số trả lời hai câu hỏi khác nhau.

**Đạt** khi số liệu thay đổi đúng theo lịch sử và sổ thu chi. Nếu mã mẫu đã có sẵn, chỉ tính lớp thực sự vừa được thêm.

## Q08 · Kiểm tra xác nhận trước khi giữ lịch

1. Trong Demo, mở **Cảnh báo rủi ro**, tìm **QZ2203 → Đăng ký nhanh**. Chỉ lớp có mã và phù hợp mới hiện nút. Kiểm tra lịch, học phí, phí và lý do cảnh báo trong bản xem trước.
2. Dùng kiểu đăng ký có giữ lịch. Để trống ô **Tôi đã đọc cảnh báo và xác minh điều kiện nhận lớp.** rồi bấm **Đã gửi trên Zalo · giữ lịch**. Phải thấy nhắc xác minh. Kiểm tra **Hồ sơ nhận lớp** chưa có hồ sơ mới cho mã này.
3. Quay lại QZ2203. Chỉ trong Demo, giả lập tình huống bạn đã xác minh và tự gửi. Tích ô xác nhận, bấm giữ lịch và đồng ý hộp thoại. Không gửi tin thật, không cung cấp mã hay chuyển tiền.
4. Kiểm tra trạng thái **Đang chờ** và thời hạn giữ. Mở lại cùng mã. Không có hồ sơ thứ hai. Kiểu **Hỏi lại điều kiện** chỉ tạo nháp để xem.
5. Vào **Thống kê săn lớp**. Số hồ sơ mới tăng 1 và số lớp đã đăng ký nhanh tăng 1. Nếu đây là ba lớp duy nhất, cả ba đều phù hợp thì tỷ lệ đăng ký nhanh là 33,3%. Số tiền thực thu vẫn giữ nguyên.

**Đạt** khi chưa xác nhận thì không giữ lịch. Nếu có tin đăng lại bổ sung cảnh báo hoặc bộ lọc thay đổi trong lúc bạn mở trang, hãy bấm **Kiểm tra lại** để lấy bản xem trước mới. Xác nhận cảnh báo không gỡ chặn nguồn, dừng khẩn cấp hay xung đột lịch.

## Q09 · Xem kết quả đăng ký, nguồn và khung giờ

1. Trong **Cơ hội nhận lớp**, bật dự đoán nếu chưa bật. Ở **Ghi kết quả đã biết**, chọn hồ sơ Demo QZ2203, bấm **Đã nhận lớp** rồi xác nhận.
2. Mở lại **Thống kê săn lớp**. Nếu chỉ có một hồ sơ và một kết quả đã biết, tỷ lệ thành công là 100% và số đã nhận là 1. Đổi sang **Không nhận được** thì tỷ lệ là 0%. **Bỏ đánh dấu** sẽ trả hồ sơ đang chờ về nhóm chưa rõ. Không còn kết quả nào thì tỷ lệ hiện dấu gạch ngang. Kết quả đã giao lớp hoặc ghi nhận trả phí trong quy trình quản lý vẫn được tính là đã nhận.
3. Chọn lần lượt **7, 28, 90 và 365 ngày qua**, thử **Ngày, Tuần, Tháng**. Sau mỗi lần đổi, bấm **Xem báo cáo**. Mở **Xem số liệu từng kỳ** để đối chiếu. Cùng khoảng ngày thì tổng giữ nguyên, trừ khi có phát sinh mới. Tuần bắt đầu vào thứ Hai. Tên kỳ đầu tiên có thể nằm trước ngày đầu bộ lọc.
4. Kiểm tra bảng nhóm và trung tâm. Nếu chưa lưu tên, hệ thống dùng tên rút gọn. Đặt tên qua **Lịch sử Bot → Lưu nguồn tin** hoặc **Nguồn tin** rồi tải lại báo cáo. Nhóm xếp theo số lớp phù hợp, trung tâm xếp theo tỷ lệ nhận thành công. Đối chiếu cả số hồ sơ có kết quả để tránh đánh giá quá cao nguồn chỉ có một mẫu.
5. Mở **Giờ ghi nhận lớp phù hợp → Xem đủ 24 giờ**. Ba mẫu ở Q06 được tính vào giờ máy chủ ghi nhận theo giờ Việt Nam, kể cả khi lịch dạy trên mẫu là 19h30.
6. Muốn kiểm tra riêng bộ đếm tin, vào **Kết nối nguồn tin** khi đang theo dõi nhóm Demo. Bấm **Thử lớp 350k** và chờ Worker xử lý xong. Xem lại báo cáo. Đối chiếu số tác vụ hoàn tất với mục **Tin đã xử lý**. Một tin có thể tạo nhiều lớp hoặc gặp lớp đã có.

**Đạt** khi thay đổi kết quả không tạo khoản thu và không nhân đôi hồ sơ. Nhả chỗ giữ Demo sau bài thử nếu cần dùng lại khung giờ. Việc nhả chỗ không xóa lịch sử hồ sơ.

## Q10 · Xuất và mở Excel

1. Lọc đúng khoảng ngày và độ chia. Bấm **Xem báo cáo → Xuất Excel**. Mở tệp Thong-ke-…-ngay.xlsx trong Downloads.
2. Kiểm tra đủ năm trang và đối chiếu với Dashboard.

| Trang | Nội dung |
| --- | --- |
| Tong_quan | Thời gian, số lớp, tỷ lệ, tiềm năng và tiền sau chi |
| Xu_huong | Số liệu theo kỳ, kể cả kỳ không có lớp |
| Nhom | Tổng hợp theo nhóm |
| Trung_tam | Số lớp, hồ sơ và kết quả theo trung tâm |
| Khung_gio | Đủ 24 giờ trong ngày theo giờ Việt Nam |

3. Kiểm tra có thể tính tổng trên các cột số. Tỷ lệ trong Excel ghi theo thang 0–100. Báo cáo không chứa tin gốc, mã người gửi, thông tin phiên hay nháp đăng ký. Tên nguồn bạn tự đặt và số tiền vẫn là thông tin riêng, hãy giữ tệp trong thư mục an toàn.
4. Có thể mở tab khác cùng phiên, thay đổi nhãn kết quả của hồ sơ Demo rồi quay lại tab báo cáo cũ bấm **Xuất Excel**. Nếu số liệu đã đổi, hệ thống yêu cầu **Xem báo cáo** lại. Sau khi tải lại mới xuất được dữ liệu hiện hành.

**Đạt** khi các trang và tổng số khớp báo cáo vừa xem.

## Q11 · Dừng khẩn cấp, khởi động lại và kiểm tra điện thoại

1. Trong Demo ghi lại số liệu, các mã QZ22 và lý do cảnh báo. Thử **Dừng khẩn cấp**. Khi Worker dừng, hệ thống phải từ chối ghi mẫu mới và tạo giữ lịch mới. Vẫn có thể xem lịch sử. Dừng khẩn cấp không tự hủy hồ sơ đã có.
2. Thoát bằng Ctrl+C, đợi tắt hẳn, chạy lại lệnh Q04. Dùng đúng tài khoản cũ. Kiểm tra còn cảnh báo và số liệu trong cùng khoảng ngày. Điểm có thể được tính lại theo giá tham khảo hoặc đánh giá nguồn mới. Hạn giữ lịch vẫn trôi theo thời gian thực. Kiểm tra lại trạng thái Worker trước khi bật tiếp.
3. Nếu đang dùng iPhone, có thể kiểm tra thêm trong Demo. Thoát cửa sổ Demo trước, chạy lệnh sau và dùng kết nối HTTPS riêng đã thiết lập ở G15.11.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -PhonePush -SkipInstall
~~~

4. Vào **Điện thoại → Thiết bị của tôi → Quyền điện thoại** trên PC. Phải dùng đúng thiết bị đã ghép với Demo. Bật **Xem lịch sử và lý do lọc** nếu muốn đọc cảnh báo. Cấp thêm **Đăng ký nhanh và giữ lịch** chỉ khi cần thử xác nhận. Lưu quyền, đóng và mở lại ứng dụng trên iPhone để nhận bản cập nhật.
5. Vào **Lớp → Tất cả lớp**, kiểm tra lý do QZ2203. Dùng QZ2202 nếu đã có hồ sơ QZ2203 và lịch đã trống. Thử bỏ trống ô xác minh trong bản xem trước. Không có giữ chỗ mới. Thu hồi lại quyền thử nếu không còn cần. Báo cáo đầy đủ và xuất Excel ở trên PC. Nội dung cảnh báo chi tiết hiện trong ứng dụng, không yêu cầu đưa thông tin nhạy cảm ra màn hình khóa.

**Đạt** khi dữ liệu đã lưu còn đủ và quyền thiết bị được tôn trọng. Nếu chưa thiết lập iPhone, có thể hoàn tất phần PC riêng. Hướng dẫn ghép và HTTPS có trong mục N11 của tài liệu G15.15–G15.17 đi kèm dự án.

## Q12 · Mở PERSONAL sau khi Demo đạt

Dừng cửa sổ Demo và dịch vụ chia sẻ dành riêng cho Demo. Đảm bảo đã có bản sao lưu PERSONAL ở Q01. Chỉ mở một tiến trình cho hồ sơ thật.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -SkipInstall
~~~

Nếu dùng cấu hình thông báo iPhone đã có, thêm -PhonePush vào lệnh trước khi khởi động. Chờ **G15.22 PERSONAL QR READY**.

1. Kiểm tra đúng tài khoản, lịch sử và bộ lọc của PERSONAL. **Thêm 3 ví dụ rủi ro** phải biến mất. Dữ liệu Demo không được đưa sang hồ sơ thật.
2. Có thể dùng **Phân tích tin** với ví dụ Q05 để xem thử mà không lưu. Không đăng bài thử yêu cầu chuyển tiền, giấy tờ hoặc OTP vào nhóm thật.
3. Muốn nhận tin mới, mở **Kết nối nguồn tin → Dùng phiên đã lưu** nếu phiên còn hạn. Kiểm tra nhóm được phép, Worker, Bot và thao tác bắt đầu theo dõi. Cơ chế QR cá nhân hiện có dùng SDK không chính thức và có rủi ro gián đoạn hoặc giới hạn tài khoản.
4. Đối chiếu một tin lớp mới được phép với bài gốc, lịch sử và thời gian ghi nhận. Chờ xử lý xong rồi tải lại báo cáo. Với bản đăng lại, hệ thống có thể thêm cảnh báo cho lớp cũ mà không tăng số lớp.
5. Tự xác minh nguồn và điều kiện. Chỉ đánh dấu đã gửi khi bạn thực sự gửi bằng Zalo. Tính năng mới không tự nhắn tin, tự chuyển tiền, tự xác nhận nhận lớp hoặc ghi giao dịch.

## Cách đọc số liệu

- **Rủi ro** cộng điểm từng dấu hiệu và giới hạn ở 100. Từ 0–24 là thấp khi đã quét, 25–59 cần kiểm tra, từ 60 là cao. Hai mức sau yêu cầu xác nhận khi giữ lịch. Dữ liệu cũ thiếu nội dung quét có thể hiện chưa rõ hoặc vẫn có cảnh báo từ thông tin khác.
- **So sánh giá** dùng tối đa 3.000 kết quả trong 90 ngày. Cần ít nhất 5 mã lớp phù hợp khác, cùng môn, khối và hình thức. Mỗi mã tính một lần. Ngưỡng đơn giá bất thường lấy mức lớn hơn giữa hai lần trung vị và trung vị cộng 4,5 lần độ lệch tuyệt đối trung vị. Nếu chưa đủ mẫu, mức tham khảo là 500.000 đ/giờ hoặc 750.000 đ/buổi. Giá cao một mình chưa chứng minh gian lận.
- **Nội dung** được quét theo từng lớp, kể cả các dòng liên hệ được bộ phân tích học phí bỏ qua. Dữ liệu bổ sung gồm cờ tín hiệu và dấu kiểm tra điều kiện. Tin có cách viết lạ, câu phủ định phức tạp hoặc OCR nhận sai vẫn có thể gây báo nhầm hoặc bỏ sót.
- **Tin đã xử lý** đếm tác vụ Worker hoàn tất theo ngày tiếp nhận còn trong cơ sở dữ liệu. Tin ngoài phạm vi, bỏ qua trước Worker hoặc đã bị dọn theo chính sách lưu trữ không có trong chỉ số này. **Lớp theo môn** đếm quyết định đã lọc trùng, có thể gồm nhiều môn từ một tin, lớp OCR đã duyệt và mẫu Demo đã lưu.
- **Đăng ký nhanh** lấy số lớp phù hợp trong kỳ có hồ sơ liên kết cũng tạo trong kỳ chia số lớp phù hợp trong kỳ. **Thành công** lấy hồ sơ đã nhận chia tổng hồ sơ rõ kết quả, tính theo ngày tạo hồ sơ và kết quả hiện tại. Hồ sơ hết hạn, chờ hay hủy chưa xác nhận kết quả không bị mặc định là thất bại.
- **Tiềm năng** tính từng lớp phù hợp có đơn giá buổi hoặc giờ quy đổi được, lịch rõ và phí xác định. Lấy tiền mỗi buổi nhân số buổi một tuần nhân 4, trừ phí. Chưa trừ đi lại hay loại lịch trùng. **Thực thu sau chi** lấy thu trừ hoàn tiền và trừ chi phí ròng sau hoàn tác trên toàn sổ trong kỳ. Cả hai số dùng đồng Việt Nam.
- **Khoảng báo cáo** gồm hôm nay theo giờ Việt Nam, từ ngày bắt đầu đến trước 0 giờ ngày kế tiếp sau ngày cuối. Tối đa 20.000 kết quả lớp mỗi lần xem. Nếu vượt giới hạn, chọn khoảng ngắn hơn.

## Xử lý tình huống thường gặp

| Hiện tượng | Hướng xử lý |
| --- | --- |
| ZIP not found | Kiểm tra thư mục Downloads và tên có bị thêm (1) hay không. Sửa biến $zip theo đúng tên tải xuống. |
| Patch SHA-256 mismatch | Giải nén lại ZIP vào thư mục mới. Giữ nguyên bộ cài và PATCH cùng phiên bản. |
| prerequisite missing hoặc preflight failed | Dừng ở Q02. Kiểm tra có đủ mã G15.20 và các tệp Git báo xung đột. Giữ nguyên sửa đổi cá nhân, tránh ép áp dụng từng phần. |
| Có tiến trình giữ khóa | Thoát phiên chạy tay bằng Ctrl+C hoặc dừng trình chạy nền ở Q01. Đợi tiến trình thoát, không xóa tệp khóa. |
| START_DOCKER_DESKTOP | Mở Docker Desktop. Khi docker info trả linux thì chạy lại kiểm thử riêng ở Q03. |
| DB_PORT_IN_USE_OR_RESERVED | Dừng phiên cũ của dự án. Kiểm tra docker ps và bỏ tham số cổng DB tự chọn nếu có. Chạy lại để dùng cơ chế chọn cổng sẵn có. |
| Không thấy hai trang mới | Kiểm tra đúng G15.22, đúng chế độ Demo hoặc PERSONAL cục bộ, nạp lại bằng Ctrl+F5. |
| Lớp không đạt hoặc không hiện Đăng ký nhanh | Xem lý do trong Lịch sử Bot. Kiểm tra mã, nguồn, lịch 28 ngày, bộ lọc, đánh giá chặn, hạn giữ và trạng thái Worker. |
| Điểm hoặc báo cáo vừa thay đổi | Dùng Kiểm tra lại trước khi giữ lịch hoặc Xem báo cáo trước khi xuất Excel. |
| Cần khôi phục | Dừng ứng dụng, giữ bản sao mã nguồn và .zatbak đúng hồ sơ. G15.21 thêm bảng bot_risk_notes và chỉ mục. Dùng quy trình khôi phục có kiểm tra của G15.8. Đảo bản vá mã nguồn riêng lẻ không đưa cơ sở dữ liệu về phiên bản trước. |

Bản PATCH rời có cùng nội dung với bản trong ZIP. Chỉ dành cho người muốn tự kiểm tra thay đổi trên G15.20. Không áp dụng lại PATCH sau khi cài ZIP. Nếu cần gửi log hỗ trợ, chỉ gửi dòng lỗi và mã bước, che ID, đường dẫn riêng, khóa, QR, phiên và nội dung nhóm.
