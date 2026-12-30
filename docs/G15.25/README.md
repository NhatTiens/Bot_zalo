# BOT ZALO · G15.25 · Hướng dẫn nghiệm thu trên Windows

Bản ứng viên phát hành dành cho máy đã cập nhật G15.24. Sau khi chạy kiểm thử và được chủ máy xác nhận, cùng bản cài này có thể chuyển sang **Stable cục bộ**. Bản vá giữ cấu trúc dữ liệu G15.8, không thêm migration hoặc gói npm, không tự đăng nhập Zalo, bật tự theo dõi hay cấp quyền điện thoại.

| Bước | Mục tiêu | Cách ghi nhận |
| --- | --- | --- |
| S01–S02 | Kiểm tra, sao lưu và cài đặt | Trình cập nhật |
| S03 | Hồi quy G15, 40 bài mẫu, 100.000 sự kiện, PostgreSQL, OCR và khôi phục | Quick tự ghi |
| S04–S06 | Giao diện, lưu dữ liệu, bộ lọc và ảnh mẫu | Chủ máy xác nhận từng mục |
| S07–S11 | Nguồn tin được phép, iPhone, khôi phục, dừng và bảo mật | Chủ máy xác nhận từng mục |
| S12 | Một lần chạy liên tục 24 đến 72 giờ | Soak tự ghi |
| S13 | Xác nhận Stable trên máy này | Finalize sau khi đạt 10 mục từ S03 đến S12 |

**Chỉ cần kiểm tra bản nâng cấp trước mắt** thì làm S01–S04. Bạn có thể dùng ứng dụng khi còn ở RC. Việc chuyển sang Stable cần hoàn tất các bước còn lại.

## S01 · Chuẩn bị trước khi cài

1. Tải BOT-ZALO-G1525.zip về Downloads, giữ nguyên tên. Bản PATCH đã nằm trong ZIP. Tệp Source là mã nguồn đầy đủ để lưu dự phòng hoặc tạo thư mục mới.
2. Dùng đúng tài khoản Windows đã tạo hồ sơ G15.8. Mở Docker Desktop, đợi Linux containers sẵn sàng. Đóng trình AutoTutor chạy tay bằng Ctrl+C và chờ hoàn thành sao lưu. Nếu đã dùng trình chạy nền, dừng riêng AutoTutor bằng lệnh dưới. Dừng cửa sổ Tailscale Serve thủ công dành cho AutoTutor nếu có. Giữ nguyên các dịch vụ khác trên máy.
3. Lưu một bản sao riêng của mã nguồn hiện tại, bao gồm tệp chưa được Git theo dõi. Giữ khóa khôi phục ngoại tuyến, tách riêng khỏi tệp sao lưu. Nhiều dòng M và ?? có thể do các bản vá cũ.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
if ($LASTEXITCODE -ne 0) { throw 'Check the running launcher first' }
git status --short
node -v
docker info --format '{{.OSType}}'
docker compose version
Test-Path .\scripts\g158\supervisor.mjs
Test-Path .\tests\g1524-recovery.test.mjs
~~~

Cần thấy Node 22.x từ 22.13, Docker linux, Docker Compose và hai dòng True. Nếu tệp thiếu, kiểm tra thư mục hoặc phiên bản G15.24.

## S02 · Kiểm tra, sao lưu và cập nhật

Mở PowerShell trong thư mục dự án. Dán nguyên khối lệnh. Không chạy hai lần cập nhật song song.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1525.zip'
$out = Join-Path $env:TEMP ('BOT-ZALO-G1525-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
$update = Join-Path $out 'Update-G1525.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD" -CheckOnly
if ($LASTEXITCODE -ne 0) { throw 'Preflight failed' }
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD" -BackupFirst
if ($LASTEXITCODE -ne 0) { throw 'Check the first error above' }
~~~

- **CHECK OK** kiểm tra SHA-256 của bản vá, khóa tiến trình và khả năng áp dụng Git. **ALREADY INSTALLED** cho biết các thay đổi đã có.
- **-BackupFirst** gọi cơ chế sao lưu có sẵn cho mỗi hồ sơ DEMO và PERSONAL đã khởi tạo. Kiểm tra dòng **BACKUP VERIFIED** cho từng hồ sơ. Nếu sao lưu lỗi, bộ cài dừng trước khi áp dụng bản vá. Nếu thấy cảnh báo không tìm thấy hồ sơ dù đã sử dụng trước đây, kiểm tra tài khoản Windows trước khi mở dữ liệu thật.
- **G15.25 UPDATE OK** cho biết đã áp dụng mã. Trình cập nhật chạy tiếp Quick. Các bản ghi nghiệm thu tách riêng khỏi dữ liệu lớp.

## S03 · Đọc kết quả tự động

Đợi đủ các dòng dưới. Dòng SUITE và LOAD còn kèm số liệu. Thông báo về Type Stripping hoặc phản hồi HTTP từ các ca cố tình gửi dữ liệu sai cần được đọc cùng kết quả tổng kết.

~~~text
G15.25 SUITE PASS
G15.25 LOAD PASS
G15.25 DATABASE, RESTORE, PRIVACY AND RECOVERY PASS
G15.25 TEST PASS (isolated Demo)
G15.25 AUTOMATED CHECKS PASS
G15.25 UPDATE AND TESTS PASS
~~~

Trên Windows dự kiến **318 bài, 318 đạt, 0 bỏ qua**. Kiểm thử gồm cả DPAPI cho phiên, hồ sơ và biên bản nghiệm thu. Nhóm kiểm tra tải dùng 500 mã nhóm tổng hợp chia thành 10 đợt 50 nhóm. Quyền theo dõi thật vẫn tối đa 60 nhóm. Phần cơ sở dữ liệu thử phục hồi vào vùng riêng, từ chối bản sao hỏng, kiểm tra rollback, ngắt giao dịch và phản ứng khi Worker lỗi bốn lần. Không cần quét QR.

Nếu mã đã cài và bước tự động chưa xong, sửa nguyên nhân trước, đóng các phiên kiểm thử cũ và chạy lại riêng Quick.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g1525.ps1 -Action Quick
~~~

Khi chạy riêng, dòng cuối là **G15.25 AUTOMATED CHECKS PASS**. Trạng thái **RC** và các bước Pending sau Quick là bình thường. Chạy trực tiếp start-g158-local.ps1 -TestOnly vẫn hữu ích để chẩn đoán. Dùng test-g1525.ps1 để ghi nhận kết quả nghiệm thu.

## S04 · Xem Nghiệm thu và kiểm tra hàng đợi Demo

Trong cửa sổ A chạy

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Đợi **G15.25 DEMO READY**, mở [Dashboard](http://127.0.0.1:3088/) và dùng owner@autotutor.local cùng mật khẩu Dashboard Demo. Nếu đã có hồ sơ mà hệ thống yêu cầu tạo mới, dừng và kiểm tra đúng tài khoản Windows.
2. Nhấn Ctrl+F5. Chọn **Nghiệm thu** ngay dưới **Vận hành**. Trong lần đầu sau Quick, thấy 1/10 mục đạt. Mở một mục S04–S11 để xem cách thử. Thử **Xuất báo cáo JSON**. Kiểm tra báo cáo chỉ chứa số liệu, trạng thái, mã bản cài và thời điểm.
3. Ghi lại thiết lập cũ. Trong **Bot & bộ lọc**, bật Bot và Worker. Với hồ sơ mẫu Toán 11 online, SV nam có kinh nghiệm 2 năm, tối thiểu 270.000 đồng/buổi, để trống thứ Ba và Năm từ 19h30–21h bốn tuần tới. Dùng nhóm chưa bị chặn và tạm bỏ điều kiện nâng cao khác trong Demo.
4. Vào **Kết nối nguồn tin → Mở danh sách mẫu**, chọn một nhóm, nhấn **Bắt đầu theo dõi**, **Tạo lớp mới G15.11**. Chờ xử lý, nhấn **Đăng lại lớp G15.11**. Kiểm tra chỉ có một lớp phù hợp mới. Vào **Vận hành**, hàng chờ trở về 0, số lỗi không tăng.

**Cách xác nhận S04–S11.** Sau khi tự kiểm tra từng mục, mở cửa sổ B tại dự án. Chỉ chạy lệnh cho mục vừa kiểm tra. Ví dụ khi S04 đạt

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g1525.ps1 -Action Confirm -Case S04 -Result Pass
~~~

Nếu chưa đạt, thay Pass bằng Fail. Các mục còn lại dùng đúng mã S05, S06, S07, S08, S09, S10 hoặc S11. Sau khi sửa và thử lại có thể cập nhật riêng mục đó. Không xác nhận hàng loạt. Nhấn **Tải lại kết quả** trên Dashboard để xem thay đổi.

## S05 · Kiểm tra bản sao và lưu sau khi mở lại

1. Ghi lại mã lớp vừa tạo, đóng Demo bằng Ctrl+C. Kiểm tra trạng thái sao lưu bằng lệnh sau.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -Status
~~~

2. Dùng đường dẫn đầy đủ đến bản .zatbak đã ghi ở S02 hoặc lấy bản thủ công mới nhất trong Demo bằng lệnh dưới. Nếu cần kiểm tra hồ sơ PERSONAL, dùng đúng thư mục PERSONAL và cờ -PersonalQR.

~~~powershell
$folder = Join-Path $env:LOCALAPPDATA 'AutoTutor\G158\DEMO\backups'
$copy = Get-ChildItem -LiteralPath $folder -Filter 'manual-*.zatbak' -File |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $copy) { throw 'No manual Demo backup' }
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -Verify $copy.FullName
~~~

3. Đợi **BACKUP AUTHENTICATED**. Mở lại Demo bằng lệnh S04. Kiểm tra lịch sử có lớp vừa tạo và cấu hình cũ. Xem lại kết quả bài khôi phục trong S03. Bản sao S02 được tạo trước lớp S04. Không cần khôi phục đè dữ liệu thật.

## S06 · Tin chữ, AI và OCR

1. Trong **Phân tích tin**, thử đoạn dưới rồi đổi giá lần lượt thành 269k/b và 350k/b. Với bộ lọc S04, mức 269k phải bị loại. Xóa giờ học để kiểm tra hệ thống yêu cầu xem xét nếu thiếu thời gian. Kiểm tra lý do chọn lớp và điểm gợi ý AI. Điểm ưu tiên không được vượt qua điều kiện loại.

~~~text
KT25261. Toán 11
Online
Yêu cầu: SV nam KN
Lịch: 2b/tuần 90p/b, T3,5 tối 7h30
HP: 350k/b
Phí: 0%
~~~

2. Trong **Đọc ảnh**, chọn ảnh mẫu tests\fixtures\g1515\lop-mau.png của dự án. So sánh mã lớp, học phí và lịch với ảnh gốc. Kiểm tra có thể chỉnh sửa trước khi duyệt. Chỉ dùng ảnh mẫu hoặc ảnh được phép.
3. Xác nhận S06 khi dữ liệu đầu ra đúng hoặc nội dung không chắc chắn được đưa về bước duyệt. Đóng Demo trước khi mở PERSONAL.

## S07 · Nguồn Zalo cá nhân thật

Kết nối cá nhân dùng thư viện không chính thức. Tài khoản có thể bị hạn chế. Chỉ thực hiện trên nhóm thử được phép với người tham gia đã đồng ý. Không cần đăng bài công khai hay gửi thông tin đăng nhập, ảnh QR, mã ghép, tệp phiên cho người khác.

1. Bật Tailscale trên Windows và iPhone. Kiểm tra tuyến trước khi mở PERSONAL. Ở cửa sổ A chạy

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
tailscale serve status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -PhonePush -SkipInstall
~~~

2. Đợi **G15.25 PERSONAL QR READY**. Nếu chưa có tuyến PERSONAL và cổng HTTPS 9443 trống, ở cửa sổ riêng chạy

~~~powershell
tailscale serve --https=9443 http://127.0.0.1:3189
~~~

3. Nếu cổng 9443 đang phục vụ ứng dụng khác, giữ nguyên và kiểm tra cấu hình. Không chuyển tiếp cổng 3088 hoặc cổng PostgreSQL. Giữ nguyên tuyến HomeGuard trên 443 nếu có.
4. Đăng nhập Dashboard PERSONAL, kiểm tra Bot và Worker. Vào **Kết nối nguồn tin → Dùng phiên đã lưu** hoặc tự quét QR mới trên PC nếu hết phiên. Chọn đúng một nhóm thử và **Bắt đầu theo dõi**. Xác nhận tài khoản và nhóm đúng. Tin do chính tài khoản đang theo dõi gửi phải bị bỏ qua.
5. Kiểm tra phiên lưu mở lại đúng chủ khi thực hiện S09. Nếu chưa có quyền thử thật thì để S07 chờ.

## S08 · Thông báo iPhone

1. Mở ứng dụng **Lớp mới** trên iPhone ở địa chỉ HTTPS riêng cổng 9443. Nếu chưa ghép, dùng hướng dẫn K10–K12 trong docs/G15.11/README.md và mã ghép tạo trên Dashboard PERSONAL.
2. Trong **Điện thoại** kiểm tra **Bật thông báo**, chọn đúng thiết bị, xác nhận giờ yên lặng và điều kiện nhận lớp. Nếu muốn nhận cảnh báo sự cố, bật **Nhận cảnh báo vận hành → Lưu quyền**. Bấm **Gửi thử** và kiểm tra màn hình khóa.
3. Nhờ tài khoản thử khác đã đồng ý gửi một tin có mã mới và điều kiện phù hợp bộ lọc hiện tại. Kiểm tra đúng mã lớp, môn và học phí trên cả PC và iPhone. Đăng lại cùng lớp trong nhóm thử để xác nhận không báo trùng.
4. Chỉ xác nhận S08 khi thấy cảnh báo thật và mở được đúng lớp. Số đo push trong Vận hành chỉ phản ánh lúc gọi gửi. Nếu thiếu thông báo, kiểm tra Focus, quyền ứng dụng, Tailscale, nhóm, tài khoản, lịch dạy và mức thu nhập yêu cầu.

## S09 · Khôi phục kết nối và khởi động cùng Windows

1. Nếu đồng ý tự nối lại nguồn đã chọn, mở **Điện thoại → Khởi động cùng Windows → Cho phép tự theo dõi** và kiểm tra đúng nhóm. Đóng cửa sổ Serve thủ công của dự án bằng Ctrl+C, sau đó đóng A, chờ sao lưu xong. Dừng theo dõi trong giao diện sẽ hủy quyền vừa cấp.
2. Dùng trình chạy nền để bật giám sát tiến trình. Không chạy song song với lệnh S07.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Start
~~~

3. Sau khoảng 30 giây chạy lệnh dưới. Nếu Docker vừa mở, đợi lâu hơn. Kiểm tra DASHBOARD_READY_3088, vào **Vận hành** xem **Có giám sát tiến trình**. Trình chạy tự quản lý tuyến 9443.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Status
~~~

4. Khi có thể thử an toàn trên máy cục bộ, tạm mất kết nối mạng 60–90 giây, kết nối lại, kiểm tra phiên và danh sách nhóm. Thử tin mới sau khôi phục. Không mặc định mọi tin đến trong lúc ngoại tuyến đều được bù. Nếu không cấp quyền tự theo dõi, nguồn phải chờ bạn kích hoạt lại.
5. Dừng dịch vụ bằng lệnh Stop bên dưới. Lưu công việc khác rồi khởi động lại Windows bình thường, đăng nhập lại và chạy Start nếu chưa có lối tắt khởi động. Kiểm tra đúng hồ sơ, cấu hình và lịch sử. Không cắt điện máy đang dùng. Bài thử sự cố trong Quick dùng dữ liệu Demo tách biệt.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
~~~

## S10 · Dừng khẩn cấp

1. Trong PERSONAL, chọn **Bot & bộ lọc → Dừng Worker**. Nếu iPhone có quyền dừng từ xa, có thể sử dụng nút tương ứng trên điện thoại.
2. Kiểm tra nguồn ngắt, quyền tự theo dõi bị hủy. Dùng Stop rồi Start như S09. Xác nhận Worker vẫn tắt, không tự mở thêm nhóm. Không cần xóa phiên.
3. Khi muốn dùng lại, bật Worker từ PC. Kết nối và cấp quyền lại theo nhu cầu. Nếu chỉ muốn đóng ứng dụng nhưng giữ quyền đã cấp cho lần sau, dùng -Action Stop.

## S11 · Dữ liệu và quyền truy cập

- Kiểm tra danh sách thiết bị đã ghép, quyền xem lịch, thu nhập và dừng từ xa. Gỡ quyền không cần thiết và kiểm tra thiết bị không còn mở được chức năng đã thu hồi.
- Xem lại **Nghiệm thu → Xuất báo cáo JSON**. Báo cáo chỉ gồm mã kiểm tra, thời gian, mã bản cài và số đo. Không gửi tệp bí mật, nội dung tin, tên nhóm, danh bạ hoặc token.
- Kiểm tra dịch vụ web máy tính chỉ ở loopback. Không công khai cổng Dashboard và cơ sở dữ liệu. Xác nhận quyền nhóm và giữ bản sao khôi phục riêng.
- Dùng Confirm với S11 khi đã kiểm tra xong. Xem lại từng dòng S04–S11 bằng Status.

## S12 · Chạy liên tục

Dùng đúng máy và tài khoản Windows. Đóng các phiên chạy khác của G15 để tránh tranh chấp khi biên dịch. Cắm nguồn, giữ máy thức, đủ dung lượng, Docker chạy ổn định. Mỗi lần thử chạy lại phần hồi quy trước, sau đó mở một tiến trình Demo tách riêng đo CPU rảnh trong 30 giây rồi mới bắt đầu đếm phút. Không sử dụng tài khoản Zalo hay gửi push thật.

Để kiểm tra cấu hình trước, có thể chạy thử 5 phút.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g1525.ps1 -Action Soak -Minutes 5
~~~

Khi sẵn sàng nghiệm thu, chạy một lần 24 giờ.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g1525.ps1 -Action Soak -Minutes 1440
~~~

Muốn kiểm tra 72 giờ, đổi 1440 thành 4320. Chỉ chạy một lệnh mỗi lần. Không cộng các lần ngắn để đủ 24 giờ. Cứ khoảng 10 phút có dòng tiến độ. Dùng Status trong cửa sổ khác để kiểm tra trạng thái. Nếu đóng cửa sổ giữa chừng, kết quả có thể giữ RUNNING. Sau khi chắc chắn bài cũ đã dừng, chạy lại bài trọn vẹn.

| Tiêu chí | Mức cần đạt |
| --- | --- |
| Thời gian | Từ 1.440 đến 4.320 phút trong cùng một phiên |
| Chu kỳ | 2 lần/phút, luân phiên tin mới và tin lặp. Trong 24 giờ có 2.880 lượt, 1.440 lớp và 1.440 lượt gọi gửi mô phỏng |
| Gián đoạn | Khoảng cách các mốc không quá 60 giây. Kiểm tra cả thời gian hệ thống và bộ đếm thời gian chạy |
| Tính đúng | Không lỗi xử lý, bỏ tin, ép bỏ hàng đợi, mất nhịp, mất quyền hoặc lỗi sao lưu. Kiểm tra lại cả các lỗi ngắn đã tự phục hồi |
| CPU và RAM | CPU rảnh tính theo một lõi dưới 3%. RSS đỉnh đo trên tiến trình Node chính dưới 300 MiB và không có cảnh báo bộ nhớ |
| P95 | Phân tích dưới 100 ms và đến lần gọi gửi đầu dưới 2.000 ms, tính trên toàn bộ lượt đo của bài chạy |
| Phạm vi | Thời gian đến màn hình iPhone và tài nguyên Docker, trình duyệt, SDK, OCR bên ngoài tiến trình chính được kiểm tra riêng |

**SOAK PASS** xác nhận số chu kỳ, tính liên tục và dữ liệu. Nếu xuất hiện **PERFORMANCE_REVIEW_REQUIRED** hoặc Pending còn PERFORMANCE, xem số đo rồi chạy lại sau khi xử lý nguyên nhân. Lần chạy dài mới sẽ thay kết quả dài trước. Phần mềm yêu cầu đúng bộ lọc và số mẫu trên cơ sở dữ liệu thử, không dùng lịch cá nhân thật.

## S13 · Xác nhận Stable trên máy

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g1525.ps1 -Action Status
~~~

| Trạng thái | Ý nghĩa |
| --- | --- |
| RC | Bản ứng viên. Xem dòng Pending để biết phần còn thiếu |
| READY | Đã đủ 10 mục. Chủ máy có thể xác nhận |
| STABLE | Đã hoàn thành xác nhận trên máy này với mã nguồn đã kiểm thử |

Khi Status hiện **READY** và **Pending: none**, chạy

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g1525.ps1 -Action Finalize
~~~

Đợi **G15.25 STABLE LOCAL PASS** rồi xem lại Nghiệm thu. Không có thao tác tải dữ liệu lên máy chủ hoặc phát hành thương mại. Nếu cần rút xác nhận thủ công, dùng -Action Revoke. Lệnh này xóa các dấu xác nhận S04–S11 khỏi biên bản hiện tại và đưa trạng thái về RC. Không thay đổi dữ liệu lớp.

Biên bản lưu tại %LOCALAPPDATA%\AutoTutor\G1525\acceptance.bin, bảo vệ theo tài khoản Windows bằng DPAPI. Bản xuất G15.25-report.json chỉ để đọc, chỉnh sửa JSON không làm thay đổi kết quả. Trạng thái gắn với mã băm các tệp của bản cài đang kiểm thử. Khi thay đổi mã nguồn đã theo dõi, hãy khởi động lại, chạy Quick và kiểm tra lại. Một lượt kiểm thử mới sẽ gỡ xác nhận Stable cũ. Các mục do chủ máy xác nhận phản ánh thao tác của người dùng, không phải chứng nhận độc lập.

## Xử lý sự cố

| Hiện tượng | Hành động |
| --- | --- |
| SHA-256 mismatch, preflight failed, prerequisite missing | Dùng ZIP nguyên gốc, kiểm tra G15.24 và thư mục gốc Git. Giữ các sửa đổi chưa commit. Không dùng git clean hoặc reset --hard. |
| Máy đang chạy hồ sơ | Dừng bằng Ctrl+C hoặc g1512.ps1 -Action Stop. Chờ kết thúc sao lưu. |
| START_DOCKER_DESKTOP, DB_PORT_IN_USE_OR_RESERVED | Kiểm tra Docker Linux, đóng phiên thử cũ, để chương trình chọn cổng tự động. Chạy Quick lại. Không xóa volume. |
| Đã UPDATE OK nhưng Quick chưa đạt | Mã đã cài. Tìm lỗi đầu tiên, sửa rồi dùng lệnh S03. |
| Không thấy mục Nghiệm thu | Kiểm tra đang dùng đúng Dashboard cục bộ, khởi động lại bằng lệnh S04 hoặc S07, nhấn Ctrl+F5. |
| INVALID_EVIDENCE, CHECK_SOURCE_WINDOWS_OR_EVIDENCE | Dùng đúng tài khoản Windows, kiểm tra đủ mã nguồn và quyền ghi thư mục. Giữ lại hồ sơ và tệp biên bản khi chẩn đoán. |
| SOAK_INTERRUPTED hoặc SOAK_STOPPED | Kiểm tra máy ngủ, cập nhật tự khởi động lại và đồng hồ. Chạy lại một phiên liên tục. |
| Chưa có điều kiện thử Zalo, iPhone hoặc chạy dài | Tiếp tục dùng RC. Để các mục tương ứng ở trạng thái chờ. |

**Khôi phục mã G15.24 nếu cần.** Dừng dịch vụ, lưu riêng mã hiện tại và kiểm tra bản sao dữ liệu. Chỉ sử dụng bản vá gốc trong ZIP và chỉ đảo khi Git báo kiểm tra đảo thành công. Nếu đã sửa các tệp sau nâng cấp, giữ thay đổi riêng trước. Đoạn này dùng biến $out của S02 trong cùng PowerShell.

~~~powershell
$patch = Join-Path $out 'BOT-ZALO-G1525.patch'
git apply --reverse --check --binary -- "$patch"
if ($LASTEXITCODE -ne 0) { throw 'Keep local edits and inspect Git context' }
git apply --reverse --binary -- "$patch"
~~~

Không cần đảo migration cho G15.25. Nếu đang chuyển máy hoặc phục hồi mã nguồn, giải nén BOT-ZALO-G1525-Source.zip vào thư mục mới. Giữ nguyên thư mục làm việc cũ. Bản nguồn không chứa thư mục .git, thư viện npm, dữ liệu PostgreSQL, phiên Zalo hoặc khóa DPAPI. Khi cần cài đủ phụ thuộc trong bản nguồn mới, dùng lệnh mở Demo S04 và bỏ -SkipInstall ở lần đầu tiên. Việc chuyển dữ liệu và phiên cá nhân sang tài khoản Windows khác cần quy trình khôi phục riêng.

## Kết quả kiểm thử khi đóng gói ngày 31/12/2026

Đây là số liệu của môi trường dựng bản phát hành, tách biệt với biên bản S03–S13 trên máy của bạn. Môi trường thử dùng Linux, Node 22.22.0, PostgreSQL 16.15, PowerShell 7.4.13 và Chromium. Cơ sở dữ liệu tạm được tạo bằng SQL cục bộ của dự án. Các bài Demo dùng trình điều khiển cơ sở dữ liệu thử thay Docker Desktop và bộ lưu hồ sơ thử thay cho DPAPI.

| Phần kiểm tra | Kết quả |
| --- | --- |
| Toàn dự án | 725/728 đạt, không lỗi. Ba bài DPAPI dành cho Windows được bỏ qua |
| Bộ G15 gồm 25 tệp | 315/318 đạt, ba bài bỏ qua nêu trên. 27 bài mới gồm 26 đạt và một bài DPAPI. Các bài G15 thuộc tổng toàn dự án |
| HTTP và PostgreSQL | 18/18 đạt. Demo kiểm tra khôi phục mới, quay lại dữ liệu trước, OCR tiếng Việt, phân quyền và chống trùng |
| Phục hồi | Phát hiện Worker lỗi 4 lần liên tiếp, ngắt giao dịch chưa ghi xong. Thử riêng dừng PostgreSQL đột ngột trên dữ liệu dùng một lần, nhận WORKER_DOWN và xác minh đúng chủ sau khi bộ thử mở lại DB và dịch vụ |
| Giao diện | Mở Nghiệm thu ở 1.440 và 390 px, tải lại, xuất JSON và đối chiếu. Bộ kiểm thử iPhone giả lập trên Chromium đạt |
| Kiểm tra tổng hợp | 40/40 tình huống phù hợp kỳ vọng. 100.000 sự kiện, 20.000 lớp phù hợp và 5.000 trường hợp gắn cờ, không rơi tin do đầy. Lần đo khi đóng gói đạt 2.634 sự kiện/giây, P95 mẫu lớp 1,6 ms |
| Kiểm tra nhanh đường xử lý của Worker | 2.880 sự kiện trong khoảng 196 giây, gồm 1.440 lớp mới và 1.440 lượt đăng lại, 1.440 lần gọi gửi mô phỏng. Bộ thử sử dụng nguồn Demo nội bộ. Khi thử dồn các lệnh HTTP, máy chủ đã trả 429 theo giới hạn tần suất. Giới hạn được giữ nguyên |
| Phiên liên tục thực đo | 6 phút, 12 chu kỳ, 6 lần gửi mô phỏng. CPU rảnh 2,4% theo một lõi trong 30 giây, RSS đỉnh đo 286,2 MiB, P95 phân tích 32,79 ms, P95 gọi gửi 151,35 ms. Không lỗi hoặc cảnh báo bộ nhớ |
| Đóng gói | Kiểm tra áp dụng, chạy lại và hoàn tác trên các bản sao G15.24 với LF, CRLF, bật và tắt autocrlf. Kiểm tra từ chối bản vá bị sửa và tệp có xung đột |

Bài kiểm tra bộ đếm mô phỏng cửa sổ 72 giờ dùng đồng hồ thử. Thời gian đó không được ghi vào S12. Cần xác nhận riêng Windows PowerShell, Docker Desktop, DPAPI, mạng riêng, Zalo và iPhone trên máy nhận. Bộ cài cập nhật và ZIP mã nguồn đầy đủ chỉ chứa mã cùng tài liệu, không kèm biên bản đã xác nhận trước.
