# BOT ZALO · G15.23 và G15.24 trên Windows

Gói nâng cấp từ G15.22. Bạn đã báo Q03 đạt. Gói này không yêu cầu thêm bảng dữ liệu, gói npm hay đăng nhập Zalo để cài đặt. Kết quả kiểm thử cách ly chưa xác nhận các thao tác Q04–Q12 trên máy thật.

| Phạm vi | Việc cần làm | Dữ liệu |
| --- | --- | --- |
| R01–R03 | Dừng, sao lưu, kiểm tra ZIP và cài | Giữ hồ sơ cũ. Bộ kiểm thử dùng Demo tạm |
| R04–R07 | Xem số liệu, thử tin, đo tải và dừng Worker | Hồ sơ Demo lưu trên máy và bộ tải giả lập |
| R08 | Chạy liên tục từ 1 tới 4.320 phút, tùy chọn | Demo tạm, gửi thông báo mô phỏng |
| R09–R12 | Chạy trên tài khoản cá nhân, kiểm tra quyền, kết nối lại và dừng khẩn cấp | Tùy chọn, dùng nhóm thử được phép và iPhone riêng |

**G15.23** giảm việc phân tích và đọc cơ sở dữ liệu lặp lại, giới hạn hàng chờ, thêm trang **Vận hành** và công cụ thử tải. **G15.24** giám sát tiến trình trong chế độ chạy nền, ghi sự kiện, theo dõi sao lưu và bổ sung cảnh báo. Cài bản vá không tự bật theo dõi, đăng ký tự chạy cùng Windows hay gửi tin nhắn Zalo.

## R01 · Dừng và sao lưu trước khi nâng cấp

1. Tải **BOT-ZALO-G1523-G1524.zip** về Downloads. Giữ nguyên tên tệp. Nếu tải thêm bản PATCH rời, chỉ dùng ZIP trong quy trình này.
2. Mở Docker Desktop, đợi động cơ Docker chạy ở chế độ Linux containers. Đăng nhập đúng tài khoản Windows đã dùng cho G15.22. Dùng Git và Node 22.x từ 22.13.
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
Test-Path .\tests\g1522-analytics.test.mjs
Test-Path .\apps\api\src\bot\intel.service.ts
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

## R02 · Giải nén và kiểm tra bản vá

Mở PowerShell trong thư mục dự án và dán nguyên khối sau.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1523-G1524.zip'
if (-not (Test-Path -LiteralPath $zip -PathType Leaf)) { throw 'ZIP not found in Downloads' }
$out = Join-Path $env:TEMP ('BOT-ZALO-G1523-G1524-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
$update = Join-Path $out 'Update-G1523-G1524.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD" -CheckOnly
if ($LASTEXITCODE -ne 0) { throw 'Preflight failed' }
~~~

**Đạt** khi thấy **G15.23-G15.24 CHECK OK** hoặc **ALREADY INSTALLED**. Kiểm tra này đối chiếu mã SHA-256 của bản vá, khóa tiến trình và ngữ cảnh thay đổi trên các tệp. Chưa sửa mã ở bước này. Giữ nguyên cửa sổ cho R03.

## R03 · Cài và chạy kiểm thử cách ly

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD"
if ($LASTEXITCODE -ne 0) { throw 'Read the first error in the log' }
~~~

Không cần đăng nhập Zalo. Bộ cài chạy -TestOnly -SkipInstall, tạo lại Prisma Client, biên dịch và kiểm thử trên cơ sở dữ liệu Demo tách biệt. Không thêm gói npm mới. Lần đầu có thể cần Internet để lấy lại phụ thuộc cũ nếu thiếu.

**Đạt** khi có UPDATE OK hoặc ALREADY INSTALLED, bộ kiểm thử 255 bài không có lỗi và cuối quá trình hiện đủ các dòng sau. Trên Windows, kiểm tra cả hai bài DPAPI được chạy.

~~~text
G15.23 + G15.24 METRICS, PRIVACY, PUSH TIMING, STOP AND RESTART PASS
G15.23 + G15.24 TEST PASS (isolated Demo)
G15.23-G15.24 UPDATE AND TESTS PASS
~~~

Nếu có UPDATE OK rồi dừng do Docker, mã đã được áp dụng. Mở lại Docker Desktop, kiểm tra docker info rồi chỉ chạy lại phần kiểm thử. Khi chạy riêng sẽ kết thúc ở dòng TEST PASS (isolated Demo).

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

Có thể chạy riêng 25 bài mới khi chẩn đoán. Phần này chưa kiểm tra nâng cấp cơ sở dữ liệu, lưu phiên, giao diện hoặc kết nối.

~~~powershell
node --experimental-strip-types --test .\tests\g1523-performance.test.mjs .\tests\g1524-recovery.test.mjs
~~~

## R04 · Mở Dashboard Demo

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Chờ **G15.24 DEMO READY**. Giữ cửa sổ PowerShell đang chạy. Vào [Dashboard trên máy tính](http://127.0.0.1:3088/) hoặc địa chỉ Web in trong cửa sổ.
2. Đăng nhập **owner@autotutor.local** bằng mật khẩu Dashboard Demo đã đặt. Nếu hồ sơ cũ bỗng yêu cầu khởi tạo mới, dừng và kiểm tra tài khoản Windows cùng thư mục dữ liệu.
3. Nhấn Ctrl+F5, chọn **Vận hành**. Sau 10–15 giây kiểm tra biểu đồ CPU, RSS và bảng **Thời gian xử lý**. Thử **Tạm ngừng cập nhật**, chờ 10 giây rồi **Cập nhật ngay** và **Tiếp tục cập nhật**. Các nút này chỉ điều khiển việc tải số liệu.
4. Kiểm tra **Tự phục hồi và sao lưu** và **Nhật ký vận hành**. Mốc gần nhất hiển thị theo giờ Việt Nam. Ở chế độ chạy tay dòng trạng thái là **Chạy thủ công**.

**Đạt** khi thời gian lấy mẫu thay đổi, vòng Worker có mẫu sau vài giây và trang không hiển thị nội dung tin, tên nhóm, người gửi, mã phiên hay mật khẩu. Nếu Worker đang tắt thì bật ở R05. Dấu gạch ngang nghĩa là chưa có mẫu.

## R05 · Theo dõi thời gian xử lý và tin trùng

1. Trong Demo, ghi lại thiết lập cũ. Tại **Bot & bộ lọc** bật Worker và Bot. Để kiểm tra một lớp phù hợp, dùng Toán 11, SV nam, kinh nghiệm 2 năm, online, tối thiểu 250.000 đồng/buổi. Tạm tắt điều kiện nâng cao khác trong Demo và dùng nguồn chưa bị chặn. Giữ trống 19h30–21h thứ Ba, thứ Năm trong bốn tuần tới.
2. Mở **Kết nối nguồn tin → Mở danh sách mẫu**. Chọn một nhóm mẫu rồi **Bắt đầu theo dõi**. Đợi nguồn chuyển sang trạng thái đang theo dõi.
3. Mở **Vận hành**, ghi lại **Tin đã xử lý** và **Lớp phù hợp**. Quay lại **Kết nối nguồn tin**, bấm **Tạo lớp mới G15.11** đúng một lần. Sau 5–10 giây mở **Vận hành** và **Cập nhật ngay**.
4. Kiểm tra số lượt **Chờ xử lý**, **Phân tích chữ** và **Từ nhận tin đến ghi xong** tăng. Với bộ lọc và lịch phù hợp, số lớp phù hợp tăng một. Hàng chờ trở về 0/100. Lỗi xử lý và tin bị bỏ do đầy không tăng.
5. Chọn **Đăng lại lớp G15.11**. Tin có thể đi qua bộ phân tích lần nữa. Kiểm tra không sinh thêm lớp phù hợp hoặc cảnh báo nhận lớp thứ hai cho cùng dữ liệu. Có thể dùng thêm **Thử lớp 350k** với lịch thứ Hai, thứ Tư. Mã BH157 đã dùng trước đó có thể được nhận diện trùng.
6. Nếu đã cấu hình OCR, thực hiện một lần đọc ảnh mẫu theo G15.15 rồi kiểm tra dòng **Đọc ảnh**. Khi khởi chạy như R04, dòng **Đến lần gửi push đầu** chưa có mẫu là bình thường.

**Đọc kết quả.** P50 là trung vị. P95 là mức mà ít nhất 95% số đo trong cửa sổ gần nhất không vượt quá. Mỗi dòng dùng tối đa 256 mẫu. Không cộng các dòng vì một số bước diễn ra trong cùng khoảng thời gian. Push tính từ lúc tin được đưa vào hàng chờ đến lúc phần mềm gọi dịch vụ gửi lần đầu. Để xác nhận giao hàng cần thấy thông báo trên iPhone ở R09 hoặc R11.

## R06 · Đo tải 100.000 tin giả lập

Đóng Demo bằng Ctrl+C nếu muốn đo riêng. Mở PowerShell trong dự án và chạy lần lượt.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
node --experimental-strip-types .\scripts\g158\bench.mjs 10000 100
node --experimental-strip-types .\scripts\g158\bench.mjs 100000 500
~~~

**Đạt** khi hiện **G15.23 SYNTHETIC COUNTS PASS** và dropped bằng 0. Với lệnh thứ hai, mong đợi 100.000 sự kiện, 10.000 sự kiện bị lọc tại nguồn, 20.000 đề nghị phù hợp và 5.000 trường hợp được gắn cờ rủi ro. Xem elapsedSeconds, eventsPerSecond, listingMs.p95 và rssMiB.peak.

Công cụ dùng bộ lọc nguồn, hàng đợi, bộ phân tích, đối chiếu lịch và đánh giá rủi ro của dự án. Dữ liệu chia 10 đợt, mỗi đợt có 50 mã nhóm giả lập. Giới hạn theo dõi thật vẫn là 60 nhóm. Bài này không đo tốc độ mạng, SQL, OCR hay thời gian đến iPhone. Không dùng tài khoản thật để tạo tải.

## R07 · Kiểm tra dừng khẩn cấp và mở lại

1. Nếu đã đóng Demo, mở lại như R04 và cho một nhóm mẫu hoạt động như R05.
2. Chọn **Bot & bộ lọc → Dừng Worker** và xác nhận. Kiểm tra nguồn tin dừng, không còn nút tạo lớp thử khi nguồn ngắt. Mở **Vận hành**, đợi khoảng 15 giây. Worker phải giữ trạng thái tắt. Việc ứng dụng còn lấy mẫu sức khỏe là bình thường.
3. Nhấn Ctrl+C trong cửa sổ chạy Demo. Chờ kết thúc sao lưu, mở lại như R04 rồi đăng nhập. Kiểm tra Worker vẫn tắt, nguồn tin chưa theo dõi. Trong nhật ký phải thấy lần đóng và lần khởi động mới. Lịch sử kết quả đã lưu vẫn còn, các bộ đếm hiệu năng trong RAM bắt đầu lại.
4. Nếu muốn sử dụng tiếp, chọn **Bật Worker** trên máy tính và chủ động kết nối nhóm. Khôi phục các điều kiện Demo cũ, đóng bằng Ctrl+C.

**Đạt** khi lệnh dừng có hiệu lực sau lần mở tiếp theo. Không cần tắt cưỡng bức Docker hay thử làm treo máy cá nhân.

## R08 · Thử chạy liên tục trong môi trường cách ly

Tùy chọn. Giữ máy thức, cắm nguồn, đảm bảo đủ dung lượng trống và Docker đang chạy. Dùng 5 phút trước. Lệnh chạy lại R03 rồi mới tính thời gian thử liên tục.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall -SoakMinutes 5
~~~

Mỗi khoảng 30 giây hệ thống đưa vào một sự kiện, luân phiên tin mới và tin lặp. Kiểm tra Worker, API, ghi nhận, khử trùng và số lần gửi mô phỏng. Mỗi 20 chu kỳ có dòng tiến độ. Chờ **G15.24 SOAK PASS** và **G15.23 + G15.24 TEST PASS (isolated Demo)**. Giữ lại thông số peakMiB, heapGrowthMiB, memoryWarning, meanCpuLastWindow, compute và push. Mẫu tăng heap cần khoảng 10 phút mới có số liệu. Nếu dừng sớm bằng Ctrl+C, coi như chưa hoàn thành.

Nếu cần thử 24 giờ, dùng lệnh sau. Đổi 1440 thành 4320 để thử 72 giờ. Chỉ chạy một bài mỗi lần. Cửa sổ và máy phải hoạt động xuyên suốt.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall -SoakMinutes 1440
~~~

**Đánh giá riêng hiệu năng.** Mốc tham khảo cho máy cá nhân là CPU Node dưới 3% lúc rảnh, RSS dưới 300 MiB, P95 phân tích dưới 100 ms và P95 từ nhận tin đến gọi gửi push dưới 2 giây. So sánh trong cùng điều kiện nguồn, bộ lọc và máy. Các dòng PASS xác nhận tính đúng của kịch bản. Nếu có cảnh báo bộ nhớ hay vượt mốc, ghi lại thông số để đánh giá riêng.
## R09 · Kết nối cá nhân và kiểm tra iPhone

Chỉ thực hiện nếu muốn chạy thật. Kết nối Zalo cá nhân dùng thư viện không chính thức, có rủi ro bị hạn chế tài khoản. Chỉ theo dõi nhóm được phép và dùng nhóm thử có sự đồng ý. Không chia sẻ QR, mật khẩu, tệp phiên, token, mã ghép thiết bị hoặc khóa khôi phục.

1. Dừng Demo. Bật Tailscale trên Windows và iPhone, đăng nhập đúng tài khoản Windows. Trong cửa sổ A chạy

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
tailscale serve status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -PhonePush -SkipInstall
~~~

2. Đợi **G15.24 PERSONAL QR READY**. Nếu cổng HTTPS 9443 trống, ở cửa sổ B chạy lệnh dưới. Nếu đã có đúng tuyến PERSONAL thì giữ nguyên trong lần chạy tay. Nếu cổng đang phục vụ ứng dụng khác, dừng ở đây để kiểm tra. Giữ nguyên dịch vụ khác trên cổng 443. Không mở Dashboard, PostgreSQL hoặc cổng điện thoại ra Internet.

~~~powershell
tailscale serve --https=9443 http://127.0.0.1:3189
~~~

3. Vào Dashboard PERSONAL trên máy tính. Ở **Điện thoại** kiểm tra **Bật thông báo → Lưu điều kiện**. Trên thiết bị iPhone đã ghép với PERSONAL, chọn **Nhận cảnh báo vận hành → Lưu quyền**. Nếu chưa ghép, làm theo K10–K12 trong hướng dẫn G15.11 với địa chỉ riêng HTTPS cổng 9443. Bấm **Gửi thử** trên PC và kiểm tra thông báo thật trên màn hình khóa.
4. Bật Bot và Worker. Vào **Kết nối nguồn tin → Dùng phiên đã lưu**. Nếu đã hết phiên, chọn **Tạo mã QR**, kiểm tra thiết bị rồi tự xác nhận bằng điện thoại. Chỉ chọn nhóm thử và bấm **Bắt đầu theo dõi**.
5. Nếu muốn tự nối lại sau lần mở tiếp theo, khi nguồn đã hoạt động, vào **Điện thoại → Khởi động cùng Windows → Cho phép tự theo dõi**. Kiểm tra số nhóm rồi xác nhận. Tải lại, kiểm tra **Đã cho phép**. Có thể bỏ qua bước cấp quyền để luôn tự chọn nhóm.
6. Dùng Ctrl+C để đóng cửa sổ B do bạn vừa mở, rồi cửa sổ A. Đợi dừng hẳn. Để kiểm tra tự nối lại, giữ nguyên quyền vừa cấp. Nút **Dừng theo dõi** sẽ hủy quyền này.

## R10 · Dùng trình chạy nền với giám sát tiến trình

Chỉ có ở PERSONAL chạy bằng trình khởi động G15.12. Cần hồ sơ đã tạo, phiên đã lưu nếu muốn tự theo dõi, Docker Desktop và Tailscale hoạt động. Kiểm tra không còn tuyến thủ công 9443 trước khi chạy. Không mở thêm cửa sổ B trong chế độ này.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Start
~~~

Chờ khoảng 30 giây rồi kiểm tra. Nếu Docker vừa mở, đợi lâu hơn và chạy lại Status.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Status
~~~

1. Chờ **DASHBOARD_READY_3088**, đăng nhập [Dashboard](http://127.0.0.1:3088/). Vào **Vận hành** tìm **Có giám sát tiến trình**. Kiểm tra trạng thái Worker, nhịp gần nhất và **Tự theo dõi**.
2. Nếu đã cấp quyền ở R09, đợi nguồn kết nối lại. Đối chiếu tài khoản và danh sách nhóm. Nếu chưa cấp quyền thì nguồn phải chờ bạn kích hoạt. Không nhập mã phiên bằng tay.
3. Có thể dùng lệnh Stop ở R12 rồi Start lại để kiểm tra khởi động chủ động. Thao tác này mở một phiên giám sát mới, bộ đếm tự khởi động lại bắt đầu từ 0.

Chỉ khi muốn tạo lối tắt và tự khởi động mỗi lần đăng nhập Windows mới dùng lệnh tùy chọn sau. Dừng trình chạy trước nếu đang mở. Cài lối tắt không thay thế thao tác cấp quyền nhóm.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Install -AtLogin
~~~

## R11 · Xác minh lớp thật, cảnh báo và khôi phục mạng

1. Để iPhone có mạng, bật quyền thông báo, kiểm tra giờ yên lặng. Dùng một tài khoản thử khác đã đồng ý gửi một bài trong nhóm thử. Dùng mã mới và điều kiện phù hợp với bộ lọc của bạn. Ví dụ dưới dành cho hồ sơ R05.

~~~text
LM72401. Toán 11
Online
Yêu cầu: SV nam KN
Lịch: 2b/tuần 90p/b, T3,5 tối 7h30
HP: 350k/b
Phí: 0%
~~~

2. Đối chiếu mã lớp trên PC và iPhone. Mở thẻ trên iPhone. Xem thời gian đến lần gửi đầu và số lượt được dịch vụ nhận trong **Vận hành**. Nếu đã có lớp phù hợp mà chưa thấy thông báo, kiểm tra cài đặt thiết bị, quyền, giờ yên lặng, điều kiện nhận, trạng thái Tailscale và Focus trên iPhone.
3. Nếu có thể ngắt mạng an toàn trên máy thử, giữ iPhone trên 4G/5G và tạm ngắt Wi-Fi máy tính khoảng 60–90 giây. Bỏ qua nếu máy đang dùng cho công việc khác hoặc bạn đang truy cập từ xa. Kết nối lại, quan sát **Nguồn tin**, **Số lần thử nối lại** và nhật ký. Nếu đã cấp quyền và phiên còn hợp lệ, kiểm tra nguồn trở về **Đang theo dõi**. Thử một mã mới sau khi kết nối ổn định.
4. Hệ thống chỉ thử lại với đúng tài khoản, nhóm, quyền và phiên bản Worker còn hiệu lực. Khi hết phiên hoặc có thay đổi cần xác nhận, kết nối lại thủ công và xét lại quyền. Không mặc định mọi tin trong lúc mất mạng đều được bù. Nếu PC mất mạng, bị tắt hoặc hệ thống gửi đang lỗi, cảnh báo sự cố cũng có thể chưa đến iPhone.

**Đạt** khi nhận đúng lớp được lọc, xác định được trạng thái nguồn sau lần khôi phục và không mở rộng tập nhóm. Tình huống mất kết nối có thể được thư viện tự xử lý trước khi dịch vụ ghi nhận lỗi. Không ép tắt Docker, xóa volume hay làm đầy RAM để thử trên hồ sơ thật.

## R12 · Dừng an toàn và kiểm tra quyền sau khi khởi động lại

1. Nếu muốn thử dừng khẩn cấp trên hồ sơ thật, chọn **Bot & bộ lọc → Dừng Worker** trên PC. Hoặc chọn **Dừng Worker** trên iPhone đã được cấp quyền dừng từ xa. Thao tác này ngắt theo dõi và hủy quyền tự theo dõi. Xác nhận danh sách nguồn không còn hoạt động.
2. Để tắt cả dịch vụ nền, chạy

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Status
~~~

3. Đợi dừng hẳn. Nếu đã dừng Worker ở mục 1, chạy Start như R10 và kiểm tra Worker vẫn tắt, quyền tự theo dõi đã hủy. Muốn hoạt động tiếp, bật lại trên PC, dùng phiên đã lưu, chọn nhóm rồi cho phép tự theo dõi nếu cần.
4. Nếu chỉ muốn tắt ứng dụng trong ngày mà giữ quyền tự theo dõi cho lần sau, chỉ dùng **-Action Stop**. Để gỡ lối tắt tự chạy, dừng dịch vụ rồi dùng **-Action Remove** với cùng tập lệnh g1512.ps1.

## Cách hệ thống phản ứng với sự cố

| Dấu hiệu | Hành vi và cách kiểm tra |
| --- | --- |
| Tin đến quá nhanh | Hàng đợi tối đa 100 tin kể cả tin đang xử lý và khoảng 768 KiB theo ước tính. Chọn tối đa bốn tin ưu tiên rồi tới một tin thường đang đợi. Giới hạn thêm 64 lần gửi văn bản chưa hoàn tất từ tiến trình SDK. Khi đầy có thể bỏ tin, xem bộ đếm và giảm số nhóm. |
| CPU, RAM | Lấy mẫu tiến trình Node chính mỗi 5 giây, tối đa 121 mẫu. CPU quy đổi theo một lõi. Kiểm tra riêng Docker, trình duyệt, SDK và OCR trong Task Manager. Cảnh báo khi RSS từ 768 MiB trong 3 mẫu liên tiếp hoặc mức heap thấp nhất tăng ít nhất 64 MiB giữa đầu và cuối cửa sổ khoảng 10 phút. Đây là dấu hiệu cần kiểm tra. |
| Worker lỗi 4 lần, API lỗi 3 lần liên tiếp hoặc hàng đợi đứng trên 90 giây | Trong chế độ có giám sát, yêu cầu mở lại dịch vụ khi không sao lưu. Áp lực RSS trong 12 mẫu liên tiếp cũng có thể dẫn đến mở lại khi hàng đợi, OCR và push đều rảnh. |
| Tiến trình con mất nhịp sau khi sẵn sàng | Sau 90 giây sẽ yêu cầu đóng. Nếu vẫn không phản hồi, chờ thêm 60 giây trước khi có thể kết thúc đúng tiến trình con do trình giám sát mở. Dừng chủ động được ưu tiên. |
| Lỗi lặp lại | Tối đa ba lần khởi động lại trong 15 phút, khoảng chờ 5, 15 và 45 giây. Phần kết nối nguồn được phép thử lại tối đa 6 lần liên tiếp. Nếu chạm giới hạn, kiểm tra Docker, Tailscale, phiên, nhóm và nhật ký trước khi chủ động Start lại. |
| Sao lưu | Dùng kho G15.8 theo từng hồ sơ, kiểm tra khi mở, định kỳ 6 giờ và khi đóng bình thường. Khi lỗi, đợi 1, 2, 4 phút rồi tăng dần đến 60 phút. Giữ bản đã xác minh gần nhất. Nếu ổ đĩa đầy, giải phóng dung lượng ngoài thư mục hồ sơ. |
| Cảnh báo | Tối đa một lần cho cùng loại cảnh báo trong 15 phút trên cùng phiên chạy, tùy cài đặt thiết bị và kết nối. Nhật ký operations-v1.json lưu tối đa 80 cặp thời điểm và mã sự kiện, giao diện hiển thị 30 mục gần nhất. |

## Nếu gặp lỗi khi nâng cấp

- **Preflight failed** hoặc **prerequisite missing**. Kiểm tra đang ở thư mục gốc Git, đủ G15.22 và giữ nguyên các chỉnh sửa riêng. Bản PATCH rời là bản tương tự trong ZIP. Đừng áp dụng lần hai.
- **START_DOCKER_DESKTOP**. Mở Docker Desktop, chờ docker info trả về linux rồi chạy lại phần kiểm thử R03.
- **DB_PORT_IN_USE_OR_RESERVED**. Đóng phiên Demo cũ và thử lại với cổng tự chọn mặc định. Nếu cần đặt cổng khác đã xác nhận trống, thêm -DbPort và số cổng đó. Không dừng tiến trình lạ theo tên hay theo cổng.
- **CHECK_PERSONAL_RUNTIME**. Kiểm tra trạng thái Docker, Tailscale, hồ sơ, tuyến riêng 9443. Để xem trực tiếp thông báo lỗi, sau khi dừng dịch vụ dùng -Action Run thay cho -Action Start.
- Nếu chương trình báo sai hồ sơ, sai khóa hoặc thiếu volume, giữ nguyên dữ liệu và bản sao. Không tạo lại chủ sở hữu, xóa thư mục AutoTutor, đặt lại mật khẩu hay xóa volume để xử lý lỗi kết nối.

## Số liệu kiểm tra khi đóng gói

Ngày 29/12/2026, môi trường Linux dùng Node 22.22 và PostgreSQL 16 cục bộ. Dữ liệu thử tổng hợp và thiết bị nhận push giả lập. Bài thử cơ sở dữ liệu dùng trình điều khiển PostgreSQL cục bộ thay cho Docker Desktop và mã hóa hồ sơ Windows. Số liệu để đối chiếu, có thể khác trên máy của bạn.

| Bài thử | Kết quả quan sát |
| --- | --- |
| Kiểm thử ngoại tuyến toàn dự án | 699 đạt, 0 lỗi, 2 bài DPAPI dành cho Windows bỏ qua. Bao gồm 25 bài mới, cả trường hợp tiến trình con thật thoát và trình giám sát khởi chạy tiến trình kế tiếp. |
| Bộ R03 phần Node | 253 đạt, 2 bài DPAPI bỏ qua. Các bài này nằm trong tổng trên. |
| HTTP và PostgreSQL | 18/18 đạt trên cơ sở dữ liệu tạm được tạo bằng các tệp SQL của dự án. |
| Mất DB trong môi trường tạm | Phát hiện WORKER_DOWN khi ngắt PostgreSQL. Sau khi bộ thử mở lại cơ sở dữ liệu và dịch vụ, kiểm tra đúng chủ hồ sơ. |
| Trình duyệt Chromium | Đăng nhập Demo, xem Vận hành ở hai độ rộng, kiểm tra tin, tạm dừng lấy mẫu, chuyển trang và bộ thử giao diện điện thoại mô phỏng đều đạt. |
| 100.000 sự kiện tổng hợp | 29,56 giây, khoảng 3.383 sự kiện/giây. Đỉnh hàng chờ 29, bỏ do đầy 0, RSS tối đa quan sát 142 MiB. P95 của 4.096 mẫu phân tích và đối chiếu lớp gần nhất là 1,6 ms. |
| Chạy liên tục 11 phút | 22 chu kỳ, 11 lượt gửi mô phỏng. RSS cao nhất 280,3 MiB, CPU trung bình cửa sổ cuối 1,5% theo một lõi. Không có cảnh báo bộ nhớ. P95 xử lý sau khi lấy tin 88 ms, P95 đến lần gọi gửi mô phỏng 131,4 ms. |

Trong một phép so sánh riêng với cùng kịch bản Demo, mỗi phiên bản nhận 35 tin mới, loại 5 lượt đầu khi tính thời gian. Tính từ trước yêu cầu HTTP đến lúc gọi bộ gửi giả lập, P50 từ 85,5 ms ở G15.22 xuống 69,1 ms ở bản mới, P95 lần lượt 136,5 và 136,6 ms. Mẫu nhỏ, chưa đủ để kết luận cải thiện P95. Số đo này bắt đầu sớm hơn số liệu push trên Dashboard.

Chưa chạy liên tục 24–72 giờ, chưa kiểm chứng phiên bản mới trên Windows với Docker Desktop, DPAPI, Tailscale, tài khoản Zalo và iPhone thật. R01–R12 hướng dẫn cách kiểm tra tại máy của bạn.
