# BOT ZALO · G15.15 – G15.17

**Hướng dẫn cập nhật Windows và kiểm thử trên PC, iPhone**

Bản ngày 25/12/2026 · Dùng Dashboard cục bộ của AutoTutor.

| Giai đoạn | Thao tác chính | Khi nào có thay đổi dữ liệu |
| --- | --- | --- |
| G15.15 | Đọc ảnh tiếng Việt rồi kiểm tra chữ và phân tích | Khi xác nhận lưu ảnh nhập tay hoặc duyệt chữ từ ảnh nhóm |
| G15.16 | Soạn nháp đăng ký, kiểm tra lịch và giữ chỗ | Khi bạn xác nhận đã gửi. Bot không tự nhắn, chuyển tiền hay nhận lớp thay bạn. |
| G15.17 | Quản lý trung tâm, nhóm và người đăng | Khi lưu hoặc sửa nguồn. Lịch sử cũ giữ nguyên quyết định ban đầu. |

**Lộ trình thử** · N01–N03 cập nhật, N04–N10 thử bằng Demo, N11 thử iPhone và N12–N13 kiểm tra nhóm thật và lưu dữ liệu. Chỉ chuyển sang PERSONAL khi Demo đạt. Bản cập nhật có thêm bảng bot_directory. Nếu đi từ G15.11 hoặc G15.13, gói cũng cài các phần còn thiếu đến G15.14.

## N01 · Dừng chương trình và sao lưu

1. Dùng tài khoản Windows đã chạy AutoTutor. Giữ một bản sao mã nguồn nếu có thay đổi riêng. Tải BOT-ZALO-G1515-G1517.zip về Downloads. Giữ nguyên tên, kiểm tra Windows có tự thêm (1) không.
2. Dừng theo dõi. Nếu đang chạy tay, nhấn Ctrl+C ở cửa sổ hệ thống và đợi dừng xong. Dừng riêng cửa sổ Serve thủ công của AutoTutor nếu có. Nếu đang dùng trình chạy nền, lệnh dưới sẽ yêu cầu dừng nó.
3. Mở Docker Desktop, chờ máy chủ sẵn sàng. Mở Windows PowerShell.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
if (Test-Path .\scripts\g1512.ps1) {
    powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
    if ($LASTEXITCODE -ne 0) { throw 'Check the G15 background launcher' }
}
git status --short
node -v
docker info --format '{{.OSType}}'
docker compose version
Test-Path .\apps\phone-pwa\hub.mjs
Test-Path .\tests\g1513-mobile.test.mjs
Test-Path .\tests\g1514-local-ai.test.mjs
~~~

Dùng Node 22.x từ 22.13, Git, Docker chạy Linux containers và Compose. Tệp sửa đổi M hoặc chưa theo dõi ?? của các lần nâng cấp trước có thể vẫn còn. Giữ chúng trên máy.

| Ba dòng cuối | Dự kiến |
| --- | --- |
| True, False, False | G15.11 |
| True, True, False | G15.13 |
| True, True, True | G15.14 hoặc đã cập nhật |
| Khác | Kiểm tra lại thư mục dự án và phiên bản trước khi cài |

Sao lưu từng hồ sơ đã có. Bỏ qua đoạn sau nếu vừa bấm **Sao lưu ngay** thành công cho từng hồ sơ trước khi dừng.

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

**Đạt** khi mỗi hồ sơ đã dùng có bản sao xác minh thành công, thường thấy G15.8 BACKUP VERIFIED. Giữ riêng tệp .zatbak và khóa khôi phục. Nếu từng có dữ liệu nhưng không thấy hồ sơ tương ứng, dừng để kiểm tra đúng tài khoản Windows và đúng máy. Tránh xóa volume, thư mục AutoTutor, tệp phiên hoặc đặt lại Git.

## N02 · Giải nén và kiểm tra trước

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1515-G1517.zip'
if (-not (Test-Path -LiteralPath $zip -PathType Leaf)) { throw 'ZIP not found in Downloads' }
$out = Join-Path $env:TEMP ('BOT-ZALO-G1515-G1517-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
$update = Join-Path $out 'Update-G1515-G1517.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD" -CheckOnly
if ($LASTEXITCODE -ne 0) { throw 'Check failed. Stop before applying.' }
~~~

**Đạt** khi thấy G15.15-G15.17 CHECK OK hoặc ALREADY INSTALLED. Trình cập nhật chọn một bản vá theo mã hiện tại, kiểm tra SHA-256 và chạy thử Git trước khi áp dụng. Nếu báo xung đột, giữ mã cũ và đọc tên tệp báo lỗi. Không chạy từng bản vá nối tiếp, không dùng git reset --hard hay git clean.

## N03 · Cài mã và chạy kiểm thử cách ly

Giữ nguyên cửa sổ PowerShell ở N02.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD"
if ($LASTEXITCODE -ne 0) { throw 'Read the first error in the test log' }
~~~

Lần đầu cần Internet để npm tải Tesseract.js, dữ liệu tiếng Việt và các gói còn thiếu. Trình chạy tự cài phần OCR còn thiếu cả khi dùng -SkipInstall. Sau khi cài, OCR xử lý tại máy. Không cần khóa AI. Bộ kiểm thử dùng Demo cách ly, không đăng nhập Zalo hay gửi Push thật. Cảnh báo ExperimentalWarning của Node có thể xuất hiện.

**Đạt** khi phần mã báo UPDATE OK hoặc ALREADY INSTALLED, phần kiểm thử báo fail 0 và cuối cùng có đủ các dòng sau.

~~~text
G15.15 + G15.16 + G15.17 OCR, REVIEW, QUICK APPLY, HOLD, SOURCES, RLS AND RESTART PASS
G15.15 + G15.16 + G15.17 TEST PASS (isolated Demo)
G15.15-G15.17 UPDATE AND TESTS PASS
~~~

Nếu mã đã cập nhật nhưng test bị gián đoạn, xử lý lỗi rồi chạy riêng lệnh sau. Kết thúc ở TEST PASS (isolated Demo) là đúng cho lệnh này.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

## N04 · Mở Dashboard Demo

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Chờ **G15.17 DEMO READY**. Giữ cửa sổ chạy. Truy cập [Dashboard](http://127.0.0.1:3088) hoặc địa chỉ Web chương trình in ra. Đăng nhập owner@autotutor.local bằng mật khẩu Dashboard Demo. Nếu mới tạo, chọn mật khẩu riêng 12–128 ký tự.
2. Trong **Bot & bộ lọc**, ghi lại cấu hình cũ của Demo. Bật Worker và Bot. Để khớp mẫu, dùng bộ lọc cơ bản, môn Toan, khối 11, SV, nam, kinh nghiệm 2 năm, ONLINE, tối thiểu 250000 đồng/buổi, không giới hạn riêng người gửi. Để trống lịch thứ Ba và thứ Năm 19h30–21h trong 28 ngày tới. Tránh sửa hồ sơ PERSONAL để ép khớp ví dụ.
3. Mở **Kết nối nguồn tin → Mở danh sách mẫu**. Chọn một nhóm mẫu rồi bấm **Bắt đầu theo dõi**.
4. Kiểm tra thanh điều hướng có **Đọc ảnh**, **Nguồn tin**, **Lịch sử Bot** và **Hồ sơ nhận lớp**. Nếu dùng trang cũ, nhấn Ctrl+F5.

## N05 · Tạo nguồn mẫu trước khi thử ảnh

1. Mở **Nguồn tin**. Tìm Sao Mai. Nếu đã có, dùng **Sửa nguồn** thay vì thêm bản trùng. Ghi lại số lớp phù hợp và tổng số hiện tại.
2. Nhập tên hiển thị **Sao Mai**, tên khác **Gia Sư Sao Mai**, chọn 5 sao, **Xử lý tin mới → Ưu tiên**, ghi chú “Đã kiểm tra điều kiện”.
3. Bấm **Thêm trung tâm** hoặc **Lưu thay đổi**. Tìm theo từ “sao mai”, kiểm tra nhãn và số sao. Sổ chứa tối đa 100 nguồn, mỗi trung tâm có tối đa 5 tên khác ngăn cách bằng dấu phẩy. Ghi chú tối đa 160 ký tự, tránh số điện thoại, liên kết và địa chỉ cụ thể.

**Đạt** khi tải lại vẫn có một nguồn đúng tên. Sao do bạn tự chấm. Quy tắc ưu tiên chỉ giúp xếp thứ tự lớp, lớp không đạt học phí hoặc bị trùng lịch vẫn bị loại.

## N06 · Đọc tệp ảnh tiếng Việt trên máy

1. Trong **Đọc ảnh → Đọc ảnh đã lưu**, chọn tệp sau rồi bấm **Đọc ảnh trên máy**.

~~~text
D:\Projects\zalo-auto-tutor-platform\tests\fixtures\g1515\lop-mau.png
~~~

2. Đối chiếu khung chữ với ảnh. Sửa lại nếu chữ, số, ký hiệu phần trăm hoặc thời gian bị nhận sai. Điểm tin cậy OCR phản ánh khả năng nhận chữ, không đánh giá độ uy tín của trung tâm.
3. Bấm **Phân tích chữ đã kiểm tra**. Chờ kết quả rồi bấm **Xóa khỏi màn hình**. Ở lần đầu hãy để N07 ghi mẫu này vào lịch sử để tránh trùng. Để kiểm thử lưu thủ công sau đó, dùng ảnh lớp khác đã được phép xử lý, kiểm tra ID nguồn và bấm **Xác nhận lưu vào lịch sử**. Luồng nhập tệp không phát Push.

| Trường | Kết quả cần đối chiếu |
| --- | --- |
| Trung tâm và mã | Sao Mai · GS15725 |
| Môn và yêu cầu | Toán 11 · online · SV nam |
| Lịch | Thứ Ba, thứ Năm · 19h30–21h · 90 phút |
| Tiền dạy | 380.000 đồng mỗi buổi |
| Phí nhận lớp | 0% |

**Đạt** khi bản xem trước đúng các thông tin trên và chưa tạo hồ sơ đăng ký. Dùng PNG hoặc JPEG tối đa 4 MiB, tối đa 8 triệu điểm ảnh và 6.000 px mỗi chiều. Cắt riêng phần bài đăng, để chữ thẳng, đủ sáng, tránh ảnh ghép nhiều cột. Với HEIC trên iPhone, xuất JPEG hoặc chụp màn hình rồi chuyển ảnh sang PC.

## N07 · Duyệt ảnh nhóm Demo và thử chống trùng

1. Trong **Đọc ảnh → Ảnh nhóm chờ duyệt**, bấm **Bật đọc ảnh nhóm**, xác nhận, rồi bấm **Thử ảnh mẫu**. Chờ vài giây, bấm **Tải lại hàng chờ** nếu cần. Nút thử chỉ có trong Demo.
2. Bấm **Mở văn bản**. Đối chiếu theo bảng N06, sửa lỗi nếu có. Nếu đã dùng mã GS15725 ở lần trước, thay bằng mã Demo mới chưa sử dụng, chẳng hạn GS15726. Chỉ thay mã để tạo dữ liệu thử trong Demo.
3. Bấm **Phân tích chữ đã kiểm tra**, xem kết quả, rồi **Duyệt và đưa vào bộ lọc**. Mở **Lịch sử Bot**. Tìm nhãn **Ảnh nhóm · đã duyệt** và trạng thái phù hợp. Vào **Thông báo** để kiểm tra lớp mới đủ điều kiện. Thử lại cùng mã và cùng điều khoản để kiểm tra chống trùng.
4. Thử thêm một ảnh rồi **Bỏ ảnh**. Thử lại và **Tắt đọc ảnh nhóm** khi ảnh còn chờ. Hàng chờ phải trống.

**Đạt** khi chỉ ảnh đã duyệt mới đi qua bộ lọc, tin trùng không tạo thêm thông báo cho cùng lớp và số lớp phù hợp của Sao Mai tăng theo kết quả mới. Hàng chờ giữ tối đa 8 bản chữ trong RAM, mỗi bản tối đa 10 phút. Máy bận hoặc hàng đầy có thể bỏ qua ảnh, có bộ đếm trên màn hình. Tệp gốc do bạn chọn vẫn ở vị trí ban đầu trên máy.

## N08 · Tạo nháp đăng ký và thử giữ lịch

1. Mở **Lịch sử Bot** và chọn lớp phù hợp từ N07. Bấm **Đăng ký nhanh**. Kiểm tra mã, môn, lịch, đơn vị học phí và phí nhận lớp. Hệ thống đối chiếu khoảng 28 ngày tính từ ngày mai, gồm lịch bận, khoảng nghỉ và thời gian đi lại khi dùng hồ sơ nâng cao.
2. Chọn **Hỏi lại điều kiện → Kiểm tra lại**. Mẫu hỏi chỉ dùng để sao chép, không có nút giữ lịch.
3. Chọn **Đầy đủ** hoặc **Ngắn gọn**, đặt 30 phút rồi bấm **Kiểm tra lại**. Có thể chọn 15, 30, 60 hoặc 120 phút. Chỉnh cách xưng hô nếu muốn, bấm **Sao chép**, thử dán vào Notepad. Bản nháp không tự mở cuộc trò chuyện và không gửi ra ngoài.
4. **Riêng Demo**, giả lập đã gửi bằng cách bấm **Đã gửi trên Zalo · giữ lịch** và đồng ý. Với dữ liệu thật, chỉ bấm sau khi chính bạn gửi đúng người và đồng ý điều kiện. Sửa chữ trong nháp không đổi giờ, phí và giá hệ thống giữ. Nếu đổi điều khoản, dừng và kiểm tra lại dữ liệu lớp.
5. Mở **Hồ sơ nhận lớp**. Kiểm tra trạng thái **Đang chờ** và hạn giữ lịch. Thử mở lại cùng quyết định, chương trình phải hiển thị hồ sơ đã có.

**Đạt** khi có đúng một hồ sơ. Giữ lịch chỉ có tác dụng trong AutoTutor, không giữ suất tại trung tâm. Hết hạn không đồng nghĩa trung tâm từ chối. Chỉ hỗ trợ đăng ký nhanh lớp có mã, trạng thái MATCHED, phí xác định, lịch rõ, mức giá một buổi hoặc một giờ. Những lớp còn thiếu điều kiện cần được kiểm tra thủ công.

## N09 · Thử xung đột và nhả lịch

1. Khi lịch N08 còn được giữ, dùng **Phân tích tin** thử một mã mới với cùng giờ. Chọn nguồn Demo đang được phép. Ví dụ dưới sử dụng tên khác của trung tâm.

~~~text
Trung tâm: Gia Sư Sao Mai
MS: GS15731. Toán 11 online
Yêu cầu: SV nam
Lịch: T3,5 19h30-21h
Học phí: 390k/b
Phí nhận lớp: 0%
~~~

2. Kiểm tra xung đột lịch. Việc tăng giá dạy không được làm mất chặn trùng giờ. Mở **Hồ sơ nhận lớp → Hủy hồ sơ và nhả lịch** ở lớp N08 rồi xác nhận. Kiểm tra **Đã hủy**.
3. Phân tích lại ví dụ khi đã nhả lịch. Nếu chỉ vướng chỗ giữ và mọi điều kiện khác đều đạt, lớp có thể phù hợp trở lại. Dùng mã mới nếu cần tạo hồ sơ Demo khác. Hồ sơ cũ vẫn còn trong lịch sử, hủy tại máy không tự nhắn cho người đăng.

**Đạt** khi không thể giữ hai lớp chồng giờ và lịch trống lại sau khi hủy. Trường hợp đã gửi Zalo nhưng máy từ chối giữ vì lịch vừa đổi, tự liên hệ người đăng để xử lý. Đừng gửi lại chỉ vì chương trình báo lỗi.

## N10 · Thử chặn, ưu tiên và thống kê nguồn

1. Mở **Lịch sử Bot → Lưu nguồn tin** trên kết quả ảnh nhóm N07. Chọn **Nhóm**, đặt tên “Nhóm thử toán”, lưu. Có thể lặp lại với **Người đăng** và tên khác. Chọn từ kết quả nhóm đã ghi nhận để chương trình tự liên kết nguồn. Ảnh nhập tay không dùng để tạo liên kết nhóm hoặc người gửi.
2. Vào **Nguồn tin**. Tìm theo tên không dấu, lọc theo chính sách, sắp xếp theo số sao hoặc số lớp phù hợp. Chọn **Sửa nguồn** ở Sao Mai, đổi thành **Chặn**, lưu và xác nhận.
3. Dùng lại ví dụ N09, đổi mã thành GS15732. Bài có dòng trung tâm trùng tên khác phải bị loại dù nhóm được ưu tiên. Kiểm tra trong phân tích. Đổi lại thành **Bình thường** hay **Ưu tiên** rồi thử mã mới. Để thử trên một nhóm cụ thể, tạo tin mới từ chính nhóm đó.
4. Nếu thử **Xóa nguồn**, dùng nguồn Demo tạo riêng. Lịch sử lớp và hồ sơ đã có vẫn được giữ. Khôi phục chính sách mong muốn sau khi thử.

**Đạt** khi chặn thắng ưu tiên, không áp dụng nhầm “Sao Mai” cho “Sao Mai Mới”. Tên trung tâm cần ghi rõ trên dòng riêng, ví dụ “Trung tâm: Sao Mai” hoặc “TTGS: Sao Mai”. Sổ đối chiếu toàn bộ tên sau chuẩn hóa. Tên viết tắt khác cần thêm vào tên khác.

Thống kê tính trên tối đa 5.000 quyết định gần nhất trong hồ sơ. Một lớp có thể tính cho cả nhóm, người đăng và trung tâm. Tỷ lệ phù hợp phụ thuộc tiêu chí cá nhân, không phản ánh tỷ lệ nhận lớp thành công. Dữ liệu cũ có thể thiếu thông tin để liên kết trung tâm. Thay đổi quy tắc không tự phân tích lại lịch sử.

## N11 · Cấp quyền riêng trên iPhone

Bỏ qua bước này nếu chỉ dùng PC. Để thử đăng ký trên iPhone, cần một lớp phù hợp chưa từng đăng ký. Dùng lại N07 trong Demo với mã mới sau khi đã nhả lịch, bỏ chặn và bật lại đọc ảnh.

1. Dừng Demo bằng Ctrl+C. Cả PC và iPhone cùng kết nối mạng riêng Tailscale. Trong cửa sổ A chạy

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -PhonePush -SkipInstall
~~~

2. Trong cửa sổ B, nếu cổng 8443 chưa được dùng và chưa có tuyến này, chạy

~~~powershell
tailscale serve --https=8443 http://127.0.0.1:3188
~~~

3. Vào **Điện thoại** trên PC. Nếu chưa ghép, mở địa chỉ HTTPS riêng đuôi :8443 bằng Safari, thêm vào màn hình chính rồi mở **Lớp Demo**. Trên PC bấm **Tạo mã ghép**, nhập 8 chữ số trên iPhone rồi bấm **Ghép và bật thông báo**.
4. Trên PC vào **Điện thoại → Thiết bị của tôi → Quyền điện thoại**. Chỉ bật **Xem lịch sử và lý do lọc**, bấm **Lưu quyền**. Tải lại iPhone, kiểm tra xem được lịch sử nhưng chưa có quyền đăng ký.
5. Trên PC bật thêm **Đăng ký nhanh và giữ lịch**, lưu. Trên iPhone tải lại, vào **Lớp → Tất cả lớp → Đăng ký nhanh → Kiểm tra lịch và tạo nháp**. Kiểm tra nội dung, sao chép rồi xác nhận giả lập trong Demo. Xem hồ sơ trên PC.
6. Tắt quyền đăng ký và lưu lại trên PC. Sau khi tải lại iPhone, không thể tạo giữ chỗ mới từ thiết bị đó. Thu hồi quyền không hủy hồ sơ đã tạo. Hủy hồ sơ Demo trên PC nếu cần.
7. Dừng hai cửa sổ chạy tay bằng Ctrl+C trước khi sang bước N12. Giữ nguyên các tuyến Tailscale của ứng dụng khác. Không công khai Dashboard hay PostgreSQL.

## N12 · Kết nối Zalo cá nhân thật

Tính năng dùng kết nối QR cá nhân hiện có qua SDK không chính thức, có rủi ro bị giới hạn tài khoản hoặc thay đổi định dạng sự kiện. Dùng nhóm thử có sự đồng ý của các thành viên liên quan. Bản cài không yêu cầu OA hay Bot Token. Không gửi mã QR, cookie, khóa phiên, nội dung nhóm hoặc mật khẩu cho người khác.

1. Trong cửa sổ A chạy lệnh dưới. Nếu không dùng iPhone, có thể bỏ -PhonePush và bỏ qua bước 2.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -PhonePush -SkipInstall
~~~

2. Chờ **G15.17 PERSONAL QR READY**. Nếu cần và cổng 9443 còn trống, mở cửa sổ B cho điện thoại. Dùng **Lớp mới** trên iPhone với đúng tuyến và quyền PERSONAL. Không chạy song song với trình nền đang quản lý cùng tuyến.

~~~powershell
tailscale serve --https=9443 http://127.0.0.1:3189
~~~

3. Trên Dashboard PERSONAL, xác nhận đúng lịch sử, quyền, bộ lọc và lịch thật. Trong **Kết nối nguồn tin** chọn **Dùng phiên đã lưu**. Nếu phiên đã hết hạn, quét QR ngay trên máy của bạn. Chọn riêng nhóm thử đã được phép, bấm **Bắt đầu theo dõi**. Bật Worker, Bot nếu cần.
4. Vào **Đọc ảnh**, bật đọc ảnh nhóm. Nhờ **một thành viên khác** đã đồng ý gửi ảnh mẫu mới dưới dạng ảnh trong nhóm thử, sau khi bật. Không dùng ảnh do chính tài khoản đang đăng nhập gửi, tin riêng, ảnh cũ, tệp tài liệu hay đường dẫn trong văn bản.
5. Chờ hàng duyệt. Bấm **Mở văn bản**, đối chiếu tin gốc trên Zalo, sửa giá, phí, mã và lịch nếu cần. Xóa thông tin liên hệ không cần thiết. Muốn chỉ thử OCR, bấm **Bỏ ảnh**. Nếu duyệt, dữ liệu phân tích sẽ vào hồ sơ PERSONAL và có thể phát thông báo.
6. Chỉ khi phù hợp và thỏa điều kiện Push mới mong đợi thông báo trên iPhone. Kiểm tra ghép thiết bị, chế độ tập trung, giờ yên lặng và chống trùng. Để thử đăng ký an toàn, dừng ở bước xem nháp. Với lớp muốn nhận thật, tự kiểm tra người nhận, dán và gửi trên Zalo. Chỉ sau đó mới xác nhận giữ lịch.
7. Tắt đọc ảnh nhóm, tạm dừng hoặc ngắt kết nối khi xong. Chế độ này cần bật lại sau khi đổi nhóm, kết nối lại hoặc khởi động lại. Quy tắc ưu tiên hoặc chặn nguồn dùng cho khâu lọc và đăng ký, không thay thế việc chọn nhóm được phép tải ảnh.

**Giới hạn hiện tại** · Chỉ nhận sự kiện chat.photo có ảnh trực tiếp HTTPS ở tên miền con zdn.vn hoặc zaloapp.com, không đi theo chuyển hướng. Ảnh cần cookie, ảnh đã hết hạn hoặc biến thể SDK khác có thể bị bỏ qua. OCR chạy tại PC sau khi tải ảnh từ Zalo. AutoTutor không lưu bản sao ảnh vào kho dữ liệu. Nếu không thấy tin, kiểm tra nhóm, thời điểm gửi và dùng **Đọc ảnh đã lưu** với tệp được phép tải về.

## N13 · Kiểm tra sau khởi động lại

1. Ghi số hồ sơ, trạng thái hủy, số sao và chính sách của một nguồn. Tạo bản sao lưu thủ công nếu muốn giữ mốc này.
2. Dừng chạy bằng Ctrl+C và đợi đóng xong. Chạy lại lệnh của đúng chế độ N04, N11 hoặc N12 với cùng tài khoản Windows.
3. Kiểm tra lịch sử, hồ sơ và đánh giá nguồn còn đủ. Nếu hạn giữ đã qua, trạng thái phải phản ánh hết hạn. Hàng chữ chưa duyệt phải trống và đọc ảnh nhóm phải tắt. Phiên QR có thể dùng lại nếu còn hiệu lực.
4. Kiểm tra chỉ các nhóm mong muốn được theo dõi, kiểm tra quyền điện thoại lần cuối. Khôi phục cấu hình Demo trước đó nếu đã thay đổi.

## Xử lý tình huống thường gặp

| Dấu hiệu | Cách xử lý |
| --- | --- |
| ZIP not found | Kiểm tra Downloads, tên tệp có (1) và phần mở rộng. Sửa biến $zip theo nơi tải. |
| Partial hoặc preflight failed | Xem tên tệp xung đột. Đối chiếu bản đang có. Giữ thay đổi riêng, không chép đè hay ép vá. |
| START_DOCKER_DESKTOP | Mở Docker Desktop và đợi docker info trả về linux rồi chạy lại N03 bằng -TestOnly. |
| DB_PORT_IN_USE_OR_RESERVED | Dừng bản AutoTutor đang chạy song song, kiểm tra docker ps và cổng đã đặt riêng. Giữ nguyên dữ liệu Docker. |
| ENOTEMPTY | Đóng cửa sổ đang chạy ứng dụng dùng thư mục phụ thuộc đó. Chỉ cài lại gói gặp lỗi. Tránh xóa phiên và thư mục dữ liệu. |
| OCR chưa sẵn sàng | Dừng ứng dụng, cài lại phần OCR bằng lệnh bên dưới rồi chạy lại N03. Với ảnh mờ, thử cắt vùng chữ và dùng ảnh mẫu trước. |
| Không giữ được lịch | Xem lại lịch 28 ngày, phí, mã lớp, nguồn chặn, trạng thái Bot và Worker. Nếu đã sửa cấu hình hoặc sổ nguồn, kiểm tra lại để lấy nháp mới. |
| Giao diện cũ trên điện thoại | Đóng hẳn ứng dụng trên màn hình chính rồi mở lại đúng Demo hoặc PERSONAL. Kiểm tra cặp quyền của đúng thiết bị. |

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
npm.cmd --prefix apps/local-ocr ci --ignore-scripts --no-fund --no-audit
~~~

**Phạm vi xác minh của bản phát hành** · Đã kiểm thử với Node 22, PostgreSQL 16, Chromium, ảnh tổng hợp PNG và JPEG, kênh Zalo và Push giả lập. Đã áp dụng thử từ G15.11, G15.13 và G15.14 bằng PowerShell trên Linux. Hai kiểm thử Windows DPAPI cần chạy trên Windows. Cần xác nhận Docker Desktop, Zalo thật và thông báo iOS trên thiết bị của bạn. Nếu gặp lỗi, chỉ chia sẻ mã lỗi và vài dòng liên quan đã che dữ liệu riêng.
