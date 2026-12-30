# AutoTutor · G15.12 và G15.13

**Dành cho máy Windows đã cài G15.11.** Làm L01–L05 trước. L06–L10 dùng tài khoản cá nhân thật, chỉ thực hiện khi đã kiểm tra G15.11 K10–K12. Có thể dừng ở Demo để dùng thử giao diện. Bản cập nhật giữ nguyên hồ sơ G15.8, cơ sở dữ liệu, nhóm đã chọn và ứng dụng đã ghép. Không có migration mới.

| Giai đoạn | Chức năng | Trạng thái sau cập nhật |
|---|---|---|
| G15.12 | Trình khởi động Windows, kiểm tra Docker Desktop và Tailscale, nối lại phiên đã lưu, cảnh báo | Chưa cài lối tắt, chưa tự theo dõi |
| G15.13 | Giao diện điện thoại, danh sách lớp, lưu lớp, lịch, thu nhập, hồ sơ lọc và dừng từ xa | Quyền mở rộng tắt trên từng điện thoại |

## L01 · Trước khi cập nhật

1. Dùng đúng tài khoản Windows đã chạy G15.11. Nếu đang chạy, nhấn **Kết nối nguồn tin → Sao lưu ngay** và chờ thời gian sao lưu thay đổi. Lưu bản sao mã nguồn đã sửa ở nơi riêng nếu cần.
2. Dừng các cửa sổ Demo, PERSONAL và Tailscale Serve thủ công của AutoTutor bằng Ctrl+C. Đợi sao lưu xong. Giữ nguyên HomeGuard và cổng 443. Không xóa volume hoặc chạy git reset hay git clean.
3. Mở Docker Desktop. Chạy các lệnh sau trong Windows PowerShell.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
git status --short
Test-Path .\apps\phone-pwa\hub.mjs
node -v
docker info --format '{{.OSType}}'
docker compose version
~~~

Cần thấy True, Node 22.x từ 22.13, linux và phiên bản Compose. Các tệp M hoặc ?? của các bản trước có thể vẫn còn. Trình cập nhật kiểm tra khả năng áp dụng bản vá trực tiếp trên cây làm việc.

## L02 · Giải nén, cập nhật và chạy kiểm thử cô lập

Chỉ cần tải ZIP. Bản vá và bộ cài đã có bên trong. Nếu Windows thêm (1) vào tên, sửa đường dẫn tương ứng.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1512-G1513.zip'
$out = Join-Path $env:TEMP ('BOT-ZALO-G1512-G1513-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
powershell -NoProfile -ExecutionPolicy Bypass -File "$out\Update-G1512-G1513.ps1" -Project "$PWD"
~~~

Bộ cài so SHA-256 của patch, kiểm tra tệp nền và khóa, kiểm tra git apply, áp dụng rồi chạy Demo. Thêm **-CheckOnly** ở cuối nếu chỉ muốn kiểm tra trước. Không áp dụng lại bản PATCH sau khi cài ZIP.

Trên Windows dự kiến 108 bài trong nhóm kiểm thử G15.7–G15.13. Đợi hết phần PostgreSQL sau dòng tổng số test. Các dòng kết thúc cần có

~~~text
G15.12 + G15.13 CONSENT, RESTART, GRANTS, HISTORY, STARS, PROFILES, CALENDAR, INCOME, REMOTE PAUSE PASS
G15.12 + G15.13 TEST PASS (isolated Demo)
G15.12-G15.13 UPDATE AND TESTS PASS
~~~

Nếu đã có UPDATE OK và sau đó gặp lỗi Docker, khắc phục nguyên nhân rồi chỉ chạy lại lệnh sau. Lệnh này kết thúc ở dòng TEST PASS của Demo.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

## L03 · Mở Demo trên máy tính và iPhone

Bật Tailscale trên cả hai thiết bị. Trên máy tính chạy cửa sổ A

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
tailscale serve status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -PhonePush -SkipInstall
~~~

Trong cửa sổ B, khi 8443 trống, chạy

~~~powershell
tailscale serve --https=8443 http://127.0.0.1:3188
~~~

1. Vào [Dashboard](http://127.0.0.1:3088) trên PC, đăng nhập owner@autotutor.local với mật khẩu Demo. Vào **Điện thoại** và lấy địa chỉ HTTPS kết thúc bằng **:8443**.
2. Trên iPhone mở **Lớp Demo** từ màn hình chính. Nếu chưa cài, dùng Safari mở URL vừa lấy, chọn Chia sẻ → Thêm vào Màn hình chính, rồi mở biểu tượng mới. Nếu chưa ghép hoặc đã thu hồi ở K09, trên PC chọn **Tạo mã ghép**. Nhập 8 chữ số trên iPhone, nhấn **Ghép và bật thông báo**, cho phép thông báo.
3. Đóng rồi mở lại ứng dụng nếu chỉ thấy giao diện G15.11. Nhấn **Tải lại** trên PC và so 6 ký tự đầu của mã máy. Kiểm tra iPhone có 5 mục **Tin mới**, **Lớp**, **Lịch & tiền**, **Bộ lọc**, **Hệ thống**.
4. Trước khi cấp quyền mở rộng, bấm **Lớp** rồi **Bộ lọc**. Dự kiến hiện *Chưa cấp quyền*. Mục Hệ thống chưa có nút Dừng Worker. Hộp thư, lưu thẻ đã nhận và trạng thái cơ bản vẫn dùng được.

## L04 · Cấp quyền và kiểm tra lớp

Trên PC mở **Điện thoại → Thiết bị của tôi → Quyền điện thoại** dưới đúng thiết bị Demo. Chọn các quyền cần thử, nhấn **Lưu quyền** và xác nhận. Tải lại iPhone. Các quyền độc lập, trừ quyền sửa hồ sơ cần cả quyền xem hồ sơ.

| Quyền | Kiểm tra trên iPhone |
|---|---|
| Xem lịch sử và lý do lọc | Lớp → Tất cả lớp, gồm cả lịch sử trước ngày ghép thiết bị |
| Xem lịch dạy và giờ bận | Lịch & tiền → Tuần dạy |
| Xem tổng thu nhập | Lịch & tiền → Thu nhập |
| Xem hồ sơ lọc | Bộ lọc, chỉ đọc khi chưa có quyền sửa |
| Sửa hồ sơ lọc | Tạo, đổi ngưỡng, bật tắt, xóa hồ sơ hoặc đổi xếp hạng trên máy tính |
| Dừng Worker từ xa | Hệ thống → Dừng Worker, cần xác nhận |
| Nhận cảnh báo vận hành | Thông báo chung khi có sự cố hệ thống đủ điều kiện gửi |

1. Trên PC bật Bot và Worker Demo. Dùng cấu hình K08 đã đạt, vào **Kết nối nguồn tin → Mở danh sách mẫu**, chọn một nhóm và **Bắt đầu theo dõi**. Tắt giờ yên lặng cho lần thử, bỏ lọc chỉ ưu tiên nếu cần.
2. Nhấn **Tạo lớp mới G15.11** một lần. Nếu chưa có MATCHED, kiểm tra lịch trống thứ Ba và thứ Năm 19:30–21:00, Toán 11 trực tuyến, 350.000 đ/buổi, phí 0%, các ngưỡng và yêu cầu của hồ sơ.
3. Mở chi tiết trên iPhone → **☆ Lưu lớp** → **Lớp → ★ Đã lưu**. Đóng và mở lại. Đối chiếu mã LM với PC. Bỏ lưu rồi kiểm tra mục đó biến mất. Mỗi điện thoại lưu tối đa 50 bản tóm tắt trong kho mã hóa ở PC, kể cả khi mục đã hết 24 giờ trong hộp thư.
4. Tại **Tất cả lớp**, thử tìm bằng mã LM hoặc gõ *toan*, chọn kết quả Phù hợp, Cần xem, Đã loại và sắp xếp theo học phí, phí, điểm hoặc thực nhận. Xem lý do với mẫu **Thử lớp 100k** nếu ngưỡng cao hơn 100k. Danh sách tải 80 mục mỗi lần. Tìm kiếm và sắp xếp áp dụng cho các mục đã tải, dùng **Tải thêm lớp** để mở rộng.
5. Trên PC bỏ quyền lịch sử và lưu. Tải lại iPhone, kiểm tra quyền bị chặn. Các thẻ chỉ lấy từ lịch sử sẽ bị gỡ khỏi danh sách đã lưu. Thẻ từ hộp thư của chính điện thoại có thể được giữ. Cấp lại quyền để tiếp tục.

## L05 · Lịch, thu nhập, bộ lọc và dừng từ xa trong Demo

1. Đối chiếu tuần hiện tại và tuần kế tiếp giữa PC và **Lịch & tiền**. Mỗi tuần từ thứ Hai đến Chủ nhật, xem được 4 tuần trước và 8 tuần sau. Lịch rút gọn chỉ có giờ, loại sự kiện và trạng thái. Nếu Demo trống, tạo một lớp mẫu và lịch dạy trên PC trước khi đối chiếu.
2. Chọn **Thu nhập**. Đối chiếu tháng hiện tại và tháng sau với Dashboard. Số đến hạn chưa trừ các khoản đã thu. Thu nhập dựa trên lớp đang quản lý, không cộng tin mới lọc được. Thiếu dữ liệu sẽ có cảnh báo.
3. Trong **Bộ lọc**, nhấn **+ Tạo hồ sơ**, đặt tên Toán Demo, chọn Toán, khối 11, Trực tuyến, tối thiểu 150000 đ/buổi. Lưu và xác nhận. Kiểm tra **Hồ sơ nâng cao** trên PC. Thử đổi ngưỡng lên 180000. Muốn áp dụng, bật **Dùng hồ sơ nâng cao** rồi nhấn **Áp dụng xếp hạng và chế độ**. Mỗi thao tác lưu riêng.
4. Mở một hồ sơ đồng thời ở hai máy, sửa và lưu từ PC trước. Thử lưu bản cũ trên điện thoại. Dự kiến bị chặn và yêu cầu tải lại. Hệ thống hỗ trợ 8 hồ sơ, khi chế độ nâng cao bật phải còn ít nhất một hồ sơ hoạt động. Vùng, nguồn, tuyến đường và quy tắc giá riêng chỉ sửa trên PC.
5. Khôi phục bộ lọc Demo ban đầu. Trong lúc nguồn Demo đang theo dõi, mở **Điện thoại → Khởi động cùng Windows → Cho phép tự theo dõi** và xác nhận. Kiểm tra trên iPhone, bấm **Hệ thống → Dừng Worker**, hủy một lần rồi thử lại và xác nhận. Worker phải chuyển sang đã dừng, nguồn ngắt kết nối và quyền tự theo dõi tắt.
6. Dừng B rồi A bằng Ctrl+C và mở lại theo L03. Kiểm tra Worker vẫn tắt, iPhone không có nút bật lại. Chỉ PC mới bật Worker và chọn nhóm. Thử thu hồi thiết bị rồi tải lại trên iPhone nếu muốn kiểm tra mất quyền. Đóng B rồi A trước khi chuyển sang PERSONAL.

## L06 · Xác nhận PERSONAL và iPhone thật

Chỉ dùng những nhóm mà bạn được phép xử lý tin. Kết nối cá nhân dựa trên thư viện không chính thức, có rủi ro bị hạn chế tài khoản. Không chia sẻ ảnh mã QR, tệp phiên, mã ghép, khóa khôi phục hoặc mật khẩu. Chạy bằng đúng tài khoản Windows cũ và giữ máy thức.

1. Nếu chưa hoàn tất K10–K12, làm theo phần PERSONAL trong docs/G15.11/README.md. Dòng READY hiện mang số phiên bản mới. Để mở lại PERSONAL thủ công, dùng cửa sổ A

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
tailscale serve status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -PhonePush -SkipInstall
~~~

2. Kiểm tra cổng 9443 chưa dùng cho dịch vụ khác. Nếu trống, ở cửa sổ B chạy

~~~powershell
tailscale serve --https=9443 http://127.0.0.1:3189
~~~

3. Mở Dashboard PERSONAL. iPhone dùng biểu tượng **Lớp mới** với địa chỉ **:9443**, tách biệt **Lớp Demo**. Nếu cần, cài và ghép theo L03. Chỉ cấp các quyền cần thiết trên thiết bị cá nhân. Khóa màn hình và bấm **Gửi thử**. Thông báo phải hiện trên chính iPhone và mở đúng thẻ.
4. Bật Bot và Worker nếu bạn muốn tiếp tục, vào **Kết nối nguồn tin → Dùng phiên đã lưu**. Chỉ quét QR mới trên PC nếu phiên cũ đã hết hạn. Chọn riêng nhóm thử có sự đồng ý, nhấn **Bắt đầu theo dõi**. Kiểm tra trạng thái WATCHING.
5. Dùng tài khoản thử khác đã đồng ý đăng một tin mới trong nhóm thử. Ví dụ sau chỉ phù hợp khi bộ lọc và lịch khớp như K08. Đổi mã chưa dùng mỗi lần thử. Không đăng tin giả vào nhóm công cộng.

~~~text
LM715231. Toán 11
Online
Yêu cầu: SV nam KN
Lịch: 2b/tuần 90p/b, T3,5 tối 7h30
HP: 350k/b
Phí: 0%
~~~

6. Đối chiếu mã và giờ giữa PC và iPhone. Thử đăng lại trong nhóm thử để xác nhận chống trùng. Kiểm tra dừng theo dõi, sau đó chủ động theo dõi lại nhóm thử trước L07. Tin do chính tài khoản đang theo dõi gửi sẽ bị bỏ qua. Ứng dụng không tự nhắn Zalo.

## L07 · Cho phép khôi phục đúng nhóm sau khi mở lại

1. Trên PC kiểm tra danh sách nhóm và tài khoản. Trong **Điện thoại → Khởi động cùng Windows** nhấn **Cho phép tự theo dõi** và xác nhận số nhóm.
2. Tải lại. **Tự theo dõi** phải hiện **Đã cho phép**. Lựa chọn này gắn với tài khoản đã lưu, đúng tập nhóm, phiên bản điều khiển Worker và dữ liệu PERSONAL trên máy này.
3. Dừng cửa sổ B rồi A bằng Ctrl+C để đóng dịch vụ. **Không bấm Dừng theo dõi** ở lần thử này vì hành động đó hủy quyền tự theo dõi. Đợi kết thúc sao lưu.
4. Nếu chưa muốn tự theo dõi, bỏ qua bước cấp quyền. Trình khởi động ở L08 vẫn mở hệ thống để bạn chọn phiên và nhóm thủ công.

## L08 · Chạy thử trình khởi động trước khi cho chạy cùng Windows

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Run
~~~

1. Lần đầu dùng **Run** để thấy lỗi nếu có. Trình khởi động kiểm tra Docker Linux, thử mở Docker Desktop ở vị trí cài chuẩn nếu cần và đợi Tailscale Running trong tối đa khoảng 5 phút. Cần hoàn thành đăng nhập và cấp phép Serve thủ công trước. Không tự cài gói npm ở chế độ này.
2. Khi thấy **G15.12 + G15.13 PERSONAL QR READY**, mở Dashboard. Trình chạy quản lý tuyến HTTPS riêng 9443 tới 127.0.0.1:3189. Không mở thêm cửa sổ B. Nó giữ nguyên tuyến đúng đã có, từ chối xung đột phát hiện khi khởi động và chỉ dừng tiến trình Serve do nó mở. Kiểm tra trạng thái sau khoảng 10–20 giây.
3. Khi đã cho phép ở L07, đợi nguồn chuyển CONNECTING → LOADING → READY → WATCHING. Một số trạng thái có thể trôi qua nhanh. Không có QR mới. Kiểm tra chính xác tập nhóm, iPhone vào được bằng mạng di động với Tailscale và một tin thử mới được xử lý đúng.
4. Chạy các lệnh sau ở cửa sổ thứ hai. Kiểm tra **Launcher running: True**, Dashboard hoạt động và chỉ có một phiên. **Stop** yêu cầu đóng đúng phiên và đợi sao lưu, vẫn giữ quyền khôi phục cho lần mở kế tiếp.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Start
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
~~~

## L09 · Lối tắt và tự mở khi đăng nhập Windows

Chỉ thực hiện sau L08. Lệnh dưới tạo hai lối tắt trên Desktop và đăng ký mở khi chính tài khoản này đăng nhập.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Install -AtLogin
~~~

- **AutoTutor G15 - Start Stop** chuyển đổi giữa mở thu nhỏ và đóng có sao lưu. Chờ Status xác nhận trước khi bấm lại.
- **AutoTutor G15 - Dashboard** mở trình duyệt tại 127.0.0.1:3088. Dịch vụ phải đang chạy.
- Đăng xuất rồi đăng nhập Windows hoặc khởi động lại máy. Dùng Status và kiểm tra lại L08. Máy cần có điện, không ngủ và có mạng. Trình khởi động bắt đầu sau đăng nhập của bạn. Không dùng quyền quản trị, không cài dịch vụ nền hệ thống.
- Muốn giữ hai lối tắt nhưng tắt tự chạy khi đăng nhập, chạy **Install** không có **-AtLogin**.

## L10 · Thử mất mạng và dừng từ iPhone

1. Khi PERSONAL đang WATCHING, ngắt mạng PC trong thời gian ngắn rồi kết nối lại. Đợi Tailscale và nguồn phục hồi, thử một mã lớp mới. Không dùng tin trong thời gian mất mạng làm tiêu chí vì hệ thống không tải bù lịch sử Zalo.
2. Với quyền tự theo dõi, sau khi phiên kết nối ngắt hẳn, ứng dụng thử nối lại có giới hạn, tăng khoảng đợi đến 120 giây, tối đa 6 lần kết nối liên tiếp trước khi cần thao tác thủ công. Khi nghi ngờ phiên hết hạn, đổi tài khoản, thiếu nhóm, Worker ngừng hoặc cổng kiểm soát bị khóa, ứng dụng dừng khôi phục. Kiểm tra trên PC và cho phép lại nếu phù hợp.
3. Nếu đã cấp quyền cảnh báo, hệ thống có thể gửi **Kiểm tra máy tính** khi phiên, mạng, Worker, nhóm hoặc tuyến có vấn đề. Loại lỗi cụ thể chỉ hiện trong ứng dụng. Có giới hạn 15 phút cho cùng loại trong một lần chạy, tuân theo giờ yên lặng và công tắc thông báo. Khi máy tắt, mất Internet hoặc Worker bị chặn, máy không thể bảo đảm gửi cảnh báo. Lỗi nhịp Worker có thể chỉ báo khi phục hồi.
4. Trên iPhone thử **Dừng Worker**. Kiểm tra PC dừng theo dõi và hủy cho phép tự theo dõi. Chạy **Stop** rồi **Start**. Worker vẫn phải tắt, không tự đăng nhập. Muốn dùng lại, bật Worker trên PC, chọn phiên, theo dõi và xác nhận L07 lần nữa.
5. Nếu muốn tắt hẳn tự theo dõi, chọn **Tắt tự theo dõi** trên PC. Thao tác này giữ luồng đang chạy cho đến khi bạn dừng. Để ngừng ngay, chọn **Dừng theo dõi** hoặc **Dừng Worker**. Mở hồ sơ bằng script cũ mà thiếu -PhonePush cũng hủy quyền tự theo dõi.

## Chẩn đoán nhanh

| Hiện tượng | Cách xử lý |
|---|---|
| START_DOCKER_DESKTOP hoặc CHECK_DOCKER_DESKTOP | Mở Docker Desktop, chờ docker info trả về linux rồi chạy lại. |
| CHECK_TAILSCALE hoặc CHECK_TOOLS | Kiểm tra Get-Command node, docker.exe, tailscale.exe và trạng thái đăng nhập Tailscale. Chạy Run ở cửa sổ thường để xem chi tiết. |
| CHECK_PERSONAL_RUNTIME | Chạy Run để lấy mã lỗi. Nếu thiếu gói, đóng trình khởi động, chạy L02 -TestOnly hoặc L06 thủ công để chuẩn bị lại. |
| TAILSCALE_9443_CONFLICT | Xem tailscale serve status. Không ghi đè dịch vụ khác, không dùng Funnel hoặc serve reset. Dừng đúng cửa sổ Serve cũ của AutoTutor nếu còn chạy. |
| Lớp mới không tải được | So đuôi 9443, kiểm tra Tailscale hai máy và Serve. Kết nối Demo dùng 8443. Không chuyển tiếp 3088, API hay PostgreSQL. |
| Không tự theo dõi | Đối chiếu L07, Worker, Bot, nhóm và tài khoản. Khởi động bằng g1512.ps1 thay cho lệnh thủ công G15.11. Phiên hết hạn cần chính bạn đăng nhập lại. |
| Phiên bản cũ trên điện thoại | Tải lại, đóng hẳn ứng dụng rồi mở lại từ màn hình chính. Chưa cần xóa ứng dụng hoặc dữ liệu máy. |
| Patch không áp dụng được | Kiểm tra bản G15.11 và các tệp đã sửa. Giữ nguyên những thay đổi của bạn. Không chạy git reset --hard hoặc git clean. |
| Mất điện thoại | Vào Điện thoại → Thu hồi trên PC, kiểm tra các hồ sơ đã chỉnh. Nếu cần thu hồi toàn bộ, dừng ứng dụng và dùng -PersonalQR -ForgetPhones của start-g158-local.ps1. |

## Gỡ tự khởi động an toàn

Dừng bản đang chạy trước. Với phiên thủ công dùng Ctrl+C. Với trình tự động dùng

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Remove
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Status
~~~

Remove gỡ lối tắt và dấu cho phép tự theo dõi. Hồ sơ, cơ sở dữ liệu, bản sao lưu, thiết bị ghép và phiên Zalo vẫn còn. Muốn thu hồi quyền điện thoại hoặc quên phiên, dùng chức năng riêng của từng mục. Bản sao PostgreSQL không mang theo ghép nối, quyền thiết bị, mục yêu thích hay phiên Zalo. Sau khi khôi phục dữ liệu hoặc đặt lại mật khẩu, ghép lại trên PC. Không gửi tệp riêng tư hoặc mã ghép cho người hỗ trợ.
