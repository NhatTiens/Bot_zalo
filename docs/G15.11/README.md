# G15.11 · Báo lớp phù hợp trên điện thoại

Bản nâng cấp cho G15.10 trên Windows. Máy tính tiếp tục đọc các nhóm bạn đã chọn và lọc lớp theo hồ sơ hiện có. Điện thoại nhận thông báo Web Push và mở bản tóm tắt chỉ đọc qua Tailscale. Không cần OA hoặc Bot Token cho luồng này.

**Lần đầu hãy làm K01–K09 ở Demo.** Chỉ chuyển sang tài khoản cá nhân ở K10. K11 và K12 là bước nghiệm thu trên thiết bị thật. Khi dùng hằng ngày, xem mục cuối.

| Chế độ | Cổng riêng trên máy tính | Cổng HTTPS của Tailscale | Biểu tượng mặc định |
|---|---|---|---|
| Demo | 127.0.0.1:3188 | 8443 | Lớp Demo |
| Zalo cá nhân | 127.0.0.1:3189 | 9443 | Lớp mới |

Dashboard vẫn ở [127.0.0.1:3088](http://127.0.0.1:3088) trên máy tính. **Tuyệt đối không chuyển tiếp cổng 3088, API hoặc PostgreSQL.** Không dùng Funnel, không mở cổng router, không chạy lệnh reset Tailscale Serve. Không thay đổi cổng 443 nếu đang dùng cho HomeGuard.

## K01 · Chuẩn bị

1. Đăng nhập tài khoản Windows đã chạy G15.10. Nếu hệ thống đang chạy, vào **Kết nối nguồn tin → Sao lưu ngay**, chờ hiện thời gian sao lưu mới. Nhấn Ctrl+C tại cửa sổ chạy hệ thống. Đóng cả phiên Demo và PERSONAL nếu có. Giữ nguyên dữ liệu, mã nguồn đang sửa và các volume Docker.
2. Mở Docker Desktop, đợi Linux engine hoạt động. Kiểm tra ở PowerShell.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
node -v
git --version
docker info --format '{{.OSType}}'
docker compose version
Test-Path .\tests\g1510-advanced.test.mjs
~~~

Cần Node 22.x từ 22.13, Docker trả về linux, Compose có phiên bản và dòng cuối là True. Tải ZIP G15.11 vào Downloads. Máy cần Internet khi cài gói web-push lần đầu.

## K02 · Cập nhật mã

Chỉ dùng **một** trong hai cách dưới đây. Nên dùng ZIP vì có kiểm tra mã băm, khóa hồ sơ, bản đã cài và chạy kiểm thử tự động.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1511.zip'
if (-not (Test-Path -LiteralPath $zip)) { throw "Khong tim thay $zip" }
$out = Join-Path $env:TEMP ('BOT-ZALO-G1511-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
powershell -NoProfile -ExecutionPolicy Bypass -File "$out\Update-G1511.ps1" -Project "$PWD"
~~~

Nếu trình duyệt thêm (1) vào tên tệp, chỉnh dòng $zip cho khớp. Có thể thêm -CheckOnly để chỉ kiểm tra khả năng cập nhật, hoặc -SkipTest để tự chạy K03. Script không commit, không push Git và không xóa thay đổi cục bộ.

**Chỉ khi dùng patch rời** mới thay khối lệnh ZIP bằng khối sau. Sau đó tự chạy K03.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$p = Join-Path $HOME 'Downloads\BOT-ZALO-G1511-Push.patch'
git apply --check --binary -- "$p"
if ($LASTEXITCODE -ne 0) { throw 'Patch khong khop. Giu nguyen du lieu va kiem tra ban G15.10.' }
git apply --binary -- "$p"
if ($LASTEXITCODE -ne 0) { throw 'Git apply failed' }
~~~

## K03 · Xác nhận kiểm thử tự động

ZIP tự chạy bước này. Nếu đã thấy **G15.11 UPDATE AND TESTS PASS**, chuyển sang K04. Nếu thấy UPDATE OK rồi gặp lỗi Docker, mã đã cài. Khắc phục lỗi và chỉ chạy lại lệnh này.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

Tên script vẫn là start-g158-local.ps1 để dùng đúng hồ sơ cũ. Dự kiến trên Windows có 86 bài kiểm thử, gồm 68 bài cũ và 18 bài mới. Kiểm tra số lỗi bằng 0. Cần chờ cả phần cơ sở dữ liệu, không dừng ở số bài đã đạt.

~~~text
G15.11 PAIR, MATCH, VAPID, DEDUP, RESTART, STOP AND REVOKE PASS (no provider calls)
G15.11 PHONE TEST PASS (simulated delivery, no live push)
~~~

Đây là thử nghiệm cô lập với dữ liệu giả. Không cần đăng nhập Zalo hoặc chạy Tailscale ở K03. Bước này chưa xác nhận điện thoại nhận được thông báo.

## K04 · Chuẩn bị mạng riêng

1. Bật Tailscale trên Windows và điện thoại. Dùng cùng mạng Tailscale, cho phép điện thoại truy cập máy tính ở cổng TCP 8443 và 9443. Nếu đang dùng HomeGuard qua Tailscale, giữ nguyên cấu hình đó.
2. Trong PowerShell, kiểm tra tình trạng máy và các tuyến đang chạy.

~~~powershell
tailscale version
(tailscale status --json | ConvertFrom-Json).BackendState
tailscale serve status
~~~

3. Trạng thái cần là Running. Kiểm tra 8443 và 9443. Nếu một cổng đã chuyển tiếp tới ứng dụng khác, dừng ở bước cấu hình cổng đó và giữ nguyên tuyến đang dùng. Nếu có thông báo cần bật Serve hoặc HTTPS, làm theo đường dẫn quản trị chính thức do Tailscale cung cấp. Dùng MagicDNS và tên kết thúc bằng .ts.net. Chỉ dùng tên máy phù hợp để đưa lên chứng thư HTTPS.
4. Chuẩn bị **hai cửa sổ PowerShell**. Cửa sổ A chạy AutoTutor, cửa sổ B chuyển tiếp HTTPS riêng. Các lệnh bên dưới chạy ở cửa sổ hiện tại và kết thúc khi nhấn Ctrl+C. Không chạy Demo và PERSONAL cùng lúc trên cùng cổng Dashboard.

## K05 · Khởi động Demo

**Cửa sổ A**

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -PhonePush -SkipInstall
~~~

Đợi **G15.11 DEMO READY**. Mở [Dashboard](http://127.0.0.1:3088) trên Windows. Nhấn Ctrl+F5. Đăng nhập bằng owner@autotutor.local và mật khẩu Dashboard Demo cũ. Chọn **Điện thoại** ở thanh bên.

**Cửa sổ B** khi 8443 còn trống

~~~powershell
tailscale serve --https=8443 http://127.0.0.1:3188
~~~

Giữ cả hai cửa sổ đang chạy. Trên điện thoại, dùng đúng địa chỉ HTTPS có đuôi **:8443** trong mục Điện thoại. Nếu URL có cảnh báo chứng chỉ, dừng lại và kiểm tra tên máy. Không bỏ qua cảnh báo. Nếu hiện trang đăng nhập Dashboard, dừng cửa sổ B bằng Ctrl+C và kiểm tra lại cổng.

## K06 · Cài ứng dụng và ghép thiết bị

**iPhone chạy iOS 16.4 trở lên**

1. Mở URL Demo bằng Safari. Nhấn Chia sẻ → Thêm vào Màn hình chính. Nếu có tùy chọn Mở dưới dạng ứng dụng web, bật tùy chọn đó rồi nhấn Thêm.
2. Đóng tab Safari và mở **Lớp Demo** bằng biểu tượng vừa tạo. Kiểm tra nhãn **Mô phỏng**. Nếu chỉ thấy hướng dẫn cài đặt, bạn vẫn đang trong trình duyệt hoặc chưa mở bằng biểu tượng.

**Android**

1. Dùng Chrome mở URL Demo. Vào menu ⋮ rồi chọn Thêm vào màn hình chính hoặc Cài đặt ứng dụng, tùy phiên bản Chrome.
2. Mở biểu tượng vừa cài. Cho phép thông báo của ứng dụng hoặc Chrome trong cài đặt Android nếu trước đây đã chặn.

**Trên cả hai hệ điều hành**

1. Trên Windows mở **Điện thoại → Tạo mã ghép**. Trên điện thoại nhập liền 8 chữ số, kể cả số 0 đầu tiên. Nhấn **Ghép và bật thông báo** và chọn Cho phép. Không nhập mật khẩu hoặc token Zalo.
2. Mỗi mã chỉ dùng được một lần, tối đa 5 lần nhập và có hiệu lực 5 phút. Tạo mã mới sẽ hủy mã trước. Không chụp hoặc gửi mã cho người khác.
3. Điện thoại phải hiện **Đã ghép**. Trên Dashboard nhấn **Tải lại**. So sánh 6 ký tự mã thiết bị, đặc biệt nếu có nhiều điện thoại. Mỗi hồ sơ hỗ trợ tối đa 5 thiết bị.

## K07 · Kiểm tra thông báo khi khóa màn hình

1. Trong **Điện thoại**, kiểm tra **Bot và Worker** ở trạng thái Sẵn sàng. Nếu cần, vào **Bot & bộ lọc** để bật hai mục này trong Demo. Không bỏ qua lệnh dừng khẩn cấp đang có hiệu lực.
2. Bật thông báo, tắt giờ yên lặng, đặt điểm tối thiểu 0, ngưỡng ưu tiên 350000 và bỏ chọn Chỉ báo lớp ưu tiên. Nhấn **Lưu điều kiện**.
3. Khóa màn hình điện thoại, sau đó bấm **Gửi thử** cạnh đúng thiết bị trên máy tính. Mỗi lần thử cách nhau ít nhất 10 giây.
4. Chờ thông báo **Demo · Thông báo thử**. Chạm vào đó. Ứng dụng cần mở đúng thẻ xác nhận thử. Nhấn **Tải lại** trên Windows để xem trạng thái.

**Đạt K07** khi chính điện thoại hiện thông báo và mở đúng thẻ. Trạng thái *Dịch vụ push đã nhận* trên Windows chỉ xác nhận yêu cầu đã được chấp nhận. Không có cam kết về độ trễ của hệ điều hành.

## K08 · Kiểm tra tin mới, ưu tiên và tin trùng

1. Trong Demo dùng cấu hình cho phép sinh viên nam, kinh nghiệm 2 năm, Toán 11 trực tuyến, 350.000 đ/buổi và phí 0%. Để trống lịch thứ Ba và thứ Năm 19:30–21:00 trong bốn tuần. Nếu đang bật hồ sơ nâng cao, kiểm tra ngưỡng và thời gian di chuyển của hồ sơ. Không thay đổi lịch thật.
2. Vào **Kết nối nguồn tin → Mở danh sách mẫu**, chọn một nhóm được phép và nhấn **Bắt đầu theo dõi**. Khóa màn hình điện thoại.
3. Nhấn **Tạo lớp mới G15.11** đúng một lần. Nút này tạo một mã LM kèm 6 số để tránh trùng những mẫu G15.10 đã dùng. Ghi lại mã trên Dashboard. Chờ bộ đếm Phù hợp tăng 1.
4. Điện thoại cần nhận **Demo · Có lớp ưu tiên**. Chạm thông báo và đối chiếu mã LM, môn Toán 11, hình thức trực tuyến, 350.000 đ/buổi, lịch T3 và T5. Màn hình khóa không hiển thị số điện thoại, tin gốc hoặc tên nhóm.
5. Chờ vài giây, nhấn **Đăng lại lớp G15.11**. Bộ đếm Trùng phải tăng 1. Không có thông báo thứ hai cho cùng mã. Nút đăng lại cần có mẫu vừa tạo trong lần chạy hiện tại.
6. Nhấn **Thử lớp 100k**. Với ngưỡng tối thiểu trên 100.000 đ/buổi, không có push mới. Nếu mẫu đã tồn tại, bộ đếm trùng có thể tăng.

Nếu không thấy Phù hợp tăng, kiểm tra **Lịch sử Bot** trước. Chỉ các quyết định MATCHED mới, đã ghi thành công từ nguồn đang theo dõi mới đi tiếp. Màn hình Phân tích tin là mô phỏng và không kích hoạt push.

## K09 · Giờ yên lặng, mạng di động và khởi động lại

1. Trong **Điện thoại**, bật giờ yên lặng, đặt lúc bắt đầu trước giờ hiện tại và lúc kết thúc sau giờ hiện tại theo giờ Việt Nam. Nhấn **Lưu điều kiện**. Thử tạo một lớp mới từ K08. Dashboard vẫn có thể ghi nhận lớp phù hợp, điện thoại không nhận thông báo. Tắt giờ yên lặng và lưu. Không gửi bù. Khoảng 22:00–07:00 đi qua nửa đêm và kết thúc đúng 07:00.
2. Với nguồn Demo bình thường, đặt ngưỡng ưu tiên 400000 và bật **Chỉ báo lớp ưu tiên**. Lưu rồi tạo thêm một lớp 350k mới. Không có push. Đưa về 350000 và tạo lớp mới khác để kiểm tra lại. Nguồn được đánh dấu ưu tiên trong G15.10 cũng có thể tạo thông báo ưu tiên. Bộ lọc điểm áp dụng trước khi báo.
3. Tắt Wi-Fi trên điện thoại, giữ 4G/5G và Tailscale. Khóa màn hình rồi thử K08 với một mã mới. Chạm thông báo phải mở đúng chi tiết qua mạng di động.
4. Nhấn **Dừng theo dõi**. Dừng cửa sổ B rồi A bằng Ctrl+C. Khởi động lại cả hai theo K05. Mở lại ứng dụng và tải lại. Thiết bị còn ghép, không có thông báo cũ gửi lại. Chủ động bật theo dõi để nhận lớp tiếp theo.
5. Trên Windows, chọn **Điện thoại → Thu hồi** cho thiết bị Demo rồi xác nhận. Tải lại trên điện thoại. Ứng dụng phải yêu cầu ghép lại, không đọc được danh sách cũ. Dừng B rồi A. Có thể xóa biểu tượng Demo sau khi thu hồi.

## K10 · Chuyển sang Zalo cá nhân

Chỉ thực hiện khi K07–K09 đạt. Dùng cùng tài khoản Windows và hồ sơ PERSONAL như H13. Kết nối cá nhân dựa trên thư viện không chính thức, có rủi ro hạn chế tài khoản. Chỉ theo dõi nhóm bạn được phép xử lý tin.

**Cửa sổ A**

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -PhonePush -SkipInstall
~~~

Đợi **G15.11 PERSONAL QR READY**. Dùng mật khẩu Dashboard PERSONAL. Nếu không muốn lưu phiên Zalo trên Windows, bỏ -RememberSession.

**Cửa sổ B** khi 9443 còn trống

~~~powershell
tailscale serve --https=9443 http://127.0.0.1:3189
~~~

Trên điện thoại mở URL mới có đuôi **:9443** và cài **Lớp mới**. Ghép lại theo K06 bằng mã của PERSONAL. Demo và PERSONAL có khóa và hộp thư riêng. Chọn **Gửi thử** như K07 trước khi bật theo dõi. Tên thông báo thử lần này không có chữ Demo.

## K11 · Nghiệm thu tin nhắn thật

1. Mở **Kết nối nguồn tin → Dùng phiên đã lưu**. Nếu phiên hết hạn, chọn **Tạo mã QR** và quét trên máy của bạn. Chọn riêng nhóm thử được phép, nhấn **Bắt đầu theo dõi**.
2. Kiểm tra Bot, Worker, giờ yên lặng, hồ sơ G15.10 và lịch trống. Dùng tài khoản thử khác có sự đồng ý gửi một tin **mới** trong nhóm. Tin do chính tài khoản đang theo dõi gửi sẽ bị bỏ qua. Không đăng dữ liệu thử vào nhóm tuyển lớp công cộng.
3. Ví dụ dưới đây dùng cùng lịch K08. Đổi mã nếu đã sử dụng và điều chỉnh cho khớp bộ lọc của bạn.

~~~text
LM826413. Toán 11
Online
Yêu cầu: SV nam 2 năm kinh nghiệm
Lịch: T3,T5 19h30-21h
HP: 350k/b
Phí: 0%
~~~

4. Khóa điện thoại và dùng 4G/5G. Đối chiếu mã trên Dashboard với chi tiết mở ra từ thông báo. Gửi lại cùng tin trong nhóm thử. Chỉ một thông báo được tạo. Thử tin nhắn riêng hoặc nhóm không chọn bằng dữ liệu giả được phép, không được tạo cảnh báo lớp.
5. Sau khi đã nhận một lớp, đóng tab Dashboard trên máy tính, giữ nguyên PowerShell, Docker, mạng và Tailscale. Thử lại với mã khác. Việc theo dõi và gửi push phải tiếp tục khi tab đã đóng.

## K12 · Dừng, thu hồi và hoạt động hằng ngày

- **Chỉ tắt báo điện thoại** bằng cách bỏ chọn Bật thông báo rồi Lưu điều kiện. Bộ lọc trên máy vẫn hoạt động. Lưu điều kiện sẽ bỏ các lượt chờ theo cấu hình cũ.
- **Dừng nguồn** tại Kết nối nguồn tin → Dừng theo dõi. Khi tắt Worker hoặc Bot, hoặc dùng Emergency Stop, các lần gửi tiếp theo sẽ bị chặn. Lệnh Gửi thử dùng nút riêng và không yêu cầu đang theo dõi nhóm, nhưng vẫn cần Bot, Worker và quyền gửi hoạt động. Thông báo đã chuyển cho dịch vụ bên ngoài trước lúc dừng có thể vẫn tới.
- **Mất điện thoại** thì thu hồi ngay trên Dashboard. Nếu không thể mở trang Điện thoại, dừng hệ thống rồi dùng lệnh dưới để xóa quyền của **tất cả điện thoại PERSONAL**, hộp thư di động và khóa push. Không xóa lớp, cấu hình, phiên Zalo hay cơ sở dữ liệu. Sau đó ghép lại các thiết bị của bạn.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -ForgetPhones
~~~

- **Mỗi lần mở máy**, chạy lại hai lệnh tại K10, vào Kết nối nguồn tin, dùng phiên đã lưu và chủ động bắt đầu theo dõi. Không cần ghép lại nếu địa chỉ, hồ sơ, khóa và quyền trên điện thoại vẫn còn. Máy Windows phải thức, có mạng, Docker và các tiến trình hoạt động để phát hiện lớp mới. Muốn tạm dùng như G15.10, bỏ -PhonePush và không chạy cửa sổ B.
- **Dữ liệu** gồm tối đa 100 thẻ rút gọn gần nhất trong 24 giờ, giới hạn theo thiết bị đã ghép lúc tạo. Cơ chế dọn thẻ hoạt động khi dịch vụ chạy. Tệp phone-v1.bin dùng khóa dẫn xuất từ hồ sơ Windows được DPAPI bảo vệ. Thông tin ghép tách khỏi bản sao PostgreSQL. Khôi phục, rollback hoặc đặt lại mật khẩu Dashboard sẽ xóa ghép nối. Mã thiết bị dùng để đọc hộp thư nằm trên điện thoại. Không chia sẻ tệp, mã ghép hoặc ảnh QR.
- **Phân phối** qua Web Push có mã hóa, dùng dịch vụ của trình duyệt. Nhà cung cấp nhận yêu cầu phân phối và thông tin liên quan, không có nội dung gốc của nhóm trong gói push. Giới hạn gửi 120 giây, thử lại tối đa 2 lần cho lỗi 429 hoặc 5xx còn hạn. Kết quả mạng không xác định không được gửi lại tự động. Mã 404 hoặc 410 sẽ thu hồi đăng ký hết hiệu lực. Không có gửi tự động vào Zalo.

## Xử lý nhanh

| Hiện tượng | Việc cần làm |
|---|---|
| START_DOCKER_DESKTOP | Đợi Docker Engine chạy rồi thực hiện K03. |
| Lỗi npm khi cài Web Push | Dừng hệ thống rồi chạy npm.cmd --prefix apps/phone-pwa ci --ignore-scripts --no-audit --no-fund từ thư mục dự án. Chạy lại K03. |
| Patch không khớp | Dừng cập nhật. Kiểm tra git status --short, giữ nguyên thay đổi cục bộ và xác nhận G15.10. Không ép áp dụng hoặc dùng git reset --hard. |
| Không có mục Điện thoại | Kiểm tra G15.11 READY, Ctrl+F5, chọn workspace cá nhân. Xác nhận có -PhonePush. |
| URL không mở được, hiện 403 hoặc 502 | Kiểm tra Tailscale cả hai máy, tên HTTPS và cổng đúng chế độ. Kiểm tra cửa sổ A đã READY và B còn chạy. Không dùng IP thay tên .ts.net. |
| PHONE_STORE_LOCKED_OR_ORIGIN_CHANGED | Kiểm tra đúng máy và tên DNS cũ. Nếu chủ động đổi tên máy, chỉ dùng -ForgetPhones sau khi chấp nhận ghép lại toàn bộ thiết bị ở chế độ đó. |
| Đã ghép nhưng không báo | Xem trạng thái từng thiết bị, quyền thông báo hệ điều hành, chế độ Tập trung, tiết kiệm pin và Internet. Gửi thử ở K07. Nếu đăng ký hết hạn, thu hồi và ghép lại. |
| Gửi thử được nhưng tin thật không báo | Xem số Phù hợp và Trùng, tình trạng nhóm, mã tin, bộ lọc G15.10, điểm và ngưỡng ưu tiên. Phân biệt tin của chính mình với tin người khác. |
| Lịch sử cũ có pushState NONE | Cột đó thuộc kênh push cũ. Dùng mục Điện thoại để kiểm tra Web Push G15.11. |
| Chạm thông báo không xem được thẻ | Giữ Tailscale bật và hai cửa sổ chạy. Kiểm tra đúng biểu tượng theo chế độ và thời hạn 24 giờ. |

Khi báo lỗi, chỉ gửi mã lỗi và bước K đang làm. Che tên máy, địa chỉ mạng riêng, mã ghép, token, khóa, QR và mọi nội dung cá nhân.

### Tài liệu chính thức

- [WebKit hướng dẫn Web Push cho ứng dụng trên màn hình chính iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [Google Chrome hướng dẫn cài ứng dụng web trên Android](https://support.google.com/chrome/answer/9658361?hl=vi&co=GENIE.Platform%3DAndroid)
- [Tailscale Serve và tham số HTTPS](https://tailscale.com/docs/reference/tailscale-cli/serve)
- [Thư viện Web Push cho Node.js](https://github.com/web-push-libs/web-push)
