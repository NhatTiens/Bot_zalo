# AutoTutor G15.14 · AI phân tích bài đăng nâng cao

Dùng **BOT-ZALO-G1514.zip** trên máy Windows đang chạy G15.11 hoặc G15.13. Trình cập nhật tự chọn đúng một bản vá. Máy dùng G15.11 sẽ nhận cả G15.12 và G15.13 trong lần cập nhật này. Nếu máy đã cập nhật một phần, trình cài sẽ dừng khi không khớp mã nguồn.

**Bắt đầu bằng M01–M06 trên Demo.** M07 kiểm tra lưu dữ liệu. M08 dành cho iPhone. M09 là kiểm thử tùy chọn với tài khoản thật. Không cần API key AI, không cần OA, Bot Token hay GPU. Phần phân tích và học chạy cục bộ. Cài bản vá không tự đăng nhập Zalo, bật quyền điện thoại, tự nhận lớp hoặc tạo lối tắt Windows.

## M01 · Chuẩn bị và sao lưu

1. Dùng đúng tài khoản Windows đang quản lý AutoTutor. Lưu ZIP vào thư mục Downloads và giữ nguyên tên file. Giữ bản sao mã nguồn hiện tại ở vị trí riêng nếu có chỉnh sửa chưa lưu trên Git.
2. Nếu chương trình đang mở, trong **Kết nối nguồn tin** bấm **Sao lưu ngay** và chờ hoàn tất. Dừng cửa sổ chạy tay bằng Ctrl+C. Nếu dùng trình chạy nền G15.12, dùng lệnh bên dưới. Chờ ứng dụng dừng. Dừng riêng cửa sổ Tailscale Serve thủ công của AutoTutor nếu có. Giữ nguyên các dịch vụ khác trên máy.
3. Mở Docker Desktop và chạy trong Windows PowerShell.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
if (Test-Path .\scripts\g1512.ps1) {
    powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
}
git status --short
node -v
docker info --format '{{.OSType}}'
docker compose version
Test-Path .\apps\phone-pwa\hub.mjs
Test-Path .\scripts\g1512.ps1
Test-Path .\tests\g1513-mobile.test.mjs
~~~

Cần Node 22.x từ 22.13, Docker trả về linux và lệnh Compose in được phiên bản. Ba dòng cuối dự kiến lần lượt là True, False, False trên G15.11 hoặc True, True, True trên G15.13. Các tệp M và ?? của các lần cập nhật trước có thể vẫn còn.

**Khuyến nghị sao lưu riêng từng hồ sơ hiện có trước khi cập nhật.** Khối lệnh sau chỉ chạy với hồ sơ đã tồn tại. Nếu đã tạo bản thủ công mới cho cả hai hồ sơ ở bước 2, có thể bỏ qua.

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

Với mỗi hồ sơ có dữ liệu, tìm dòng **G15.8 BACKUP VERIFIED** và giữ tệp .zatbak riêng. Không chia sẻ khóa khôi phục, tệp phiên, mã QR hoặc mật khẩu. G15.14 thêm bảng bot_learning. Lần mở đầu tiên của mỗi hồ sơ cũ sẽ kiểm tra chủ sở hữu, sao lưu tự động trước migration và giữ lại lịch sử. Sau migration, chỉ đảo mã nguồn về phiên bản cũ có thể khiến chương trình từ chối mở cơ sở dữ liệu mới.

## M02 · Cài đặt bằng một lệnh cập nhật

Dán toàn bộ khối này vào PowerShell sau khi đã dừng ứng dụng. Giữ cả hai bản vá cạnh Update-G1514.ps1 trong thư mục giải nén.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1514.zip'
$out = Join-Path $env:TEMP ('BOT-ZALO-G1514-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
powershell -NoProfile -ExecutionPolicy Bypass -File "$out\Update-G1514.ps1" -Project "$PWD" -CheckOnly
if ($LASTEXITCODE -ne 0) { throw 'Preflight failed' }
powershell -NoProfile -ExecutionPolicy Bypass -File "$out\Update-G1514.ps1" -Project "$PWD"
~~~

- **G15.14 CHECK OK** xác nhận bản vá có thể áp dụng. Trình cài so sánh SHA-256 của bản vá rồi kiểm tra bằng Git.
- **G15.14 UPDATE OK** hoặc **G15.14 ALREADY INSTALLED** xác nhận phần mã. Chờ chạy xong cả PostgreSQL.
- Trên Windows dự kiến nhóm kiểm thử G15.7–G15.14 có **135 bài**, không lỗi. Bộ kiểm thử cô lập dùng dữ liệu giả và mô phỏng chuyển thông báo, không đăng nhập Zalo.
- Chỉ đánh dấu M02 đạt khi thấy cả các dòng sau ở cuối.

~~~text
G15.14 AI, RLS, DEMO, DEDUP, FEEDBACK, PHONE PERMISSIONS, RESTART AND FORGET PASS
G15.14 LOCAL AI TEST PASS (isolated Demo)
G15.14 UPDATE AND TESTS PASS
~~~

Nếu đã có UPDATE OK nhưng Docker chưa sẵn sàng, mở Docker và chạy lại phần test sau khi Docker báo linux. Lệnh riêng này kết thúc ở LOCAL AI TEST PASS.

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

Tệp BOT-ZALO-G1514.patch tải riêng chỉ dành cho mã nguồn G15.13. Người dùng ZIP bỏ qua tệp rời. Không áp cả hai bản vá vào cùng dự án.

## M03 · Mở Demo và đặt điều kiện thử

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Chờ **G15.14 DEMO READY**. Mở [Dashboard trên máy](http://127.0.0.1:3088) hoặc địa chỉ Web in ra. Dùng owner@autotutor.local và mật khẩu Dashboard Demo đã đặt. Lần khởi tạo mới sẽ yêu cầu mật khẩu riêng 12–128 ký tự. Nếu đã từng có dữ liệu nhưng bất ngờ bị hỏi tạo hồ sơ mới, dừng và kiểm tra tài khoản Windows cùng chế độ đang chọn.
2. Ghi lại cấu hình Demo trước khi đổi. Trong **Bot & bộ lọc**, bật Worker rồi bật Bot nếu đang tắt. Để đối chiếu đúng bảng M04, dùng bộ lọc cơ bản Demo, môn Toan, khối 11, SV, nam, 2 năm kinh nghiệm, cho phép ONLINE, tối thiểu 250000 đồng/buổi, không lọc riêng người gửi. Giữ lịch thứ Ba và thứ Năm 19h30–21h trống trong 28 ngày tới. Nếu đang bật hồ sơ nâng cao, tạm tắt riêng trong Demo hoặc chấp nhận kết quả theo bộ lọc đang dùng.
3. Trong **Kết nối nguồn tin → Mở danh sách mẫu**, chọn một nhóm mẫu rồi bấm **Bắt đầu theo dõi**. Chờ số nhóm đang theo dõi là 1. Demo không yêu cầu quét mã Zalo.
4. Mở **Lịch sử Bot**. Với hồ sơ chưa từng bật học, khối **AI cục bộ · Đã tắt học** hiển thị đầu trang.

## M04 · Phân tích thử mà không ghi lịch sử

Vào **Phân tích tin → Mẫu AI 6 lớp → Phân tích**. Giữ ID nhóm đã điền từ nguồn được phép. So sánh theo mã vì kết quả có thể được sắp xếp lại.

| Mã | Học phí mỗi buổi | Dự kiến với cấu hình M03 | Điều cần đối chiếu |
|---|---:|---|---|
| AI1401 | 360.000 đ | Phù hợp | Hiểu onln, HPhí và PNL, nhận diện tìm gia sư |
| AI1402 | 400.000 đ | Phù hợp | Hiểu Toán11, Y.C và lương dạy theo ca |
| AI1403 | 380.000 đ | Phù hợp | Tách học phí và miễn phí nhận lớp |
| AI1404 | 350.000 đ | Cần xem lại | Gợi ý Toam thành Toán, phát hiện học thử và phí cố định 200.000 đ |
| AI1405 | 360.000 đ | Cần xem lại | Chọn 2 buổi từ thứ Hai đến thứ Sáu trong khung 18h–21h, mỗi buổi 90 phút |
| AI1406 | 100.000 đ | Đã loại | Thấp hơn mức tối thiểu |

**Đạt khi** có 6 kết quả, 3 phù hợp, 2 cần xem lại và 1 đã loại. Mở **Cách tính điểm** để xem tiêu chí đạt và lý do bị trừ điểm. AI1405 cần xác nhận giờ với người đăng dù lịch cá nhân còn trống. Mở lại **Lịch sử Bot** và xác nhận thao tác phân tích thử chưa thêm 6 quyết định.

Thử riêng từng mẫu sau trong ô **Tin đăng**.

~~~text
MS: LK1407. Toán 11 ONL | SV nam | T3,5 19h30-21h | HP 380k/b | Phí nhận lớp 0% tháng đầu 10% tháng sau
~~~

Phí nhiều mức cần kiểm tra. Không xác nhận miễn phí.

~~~text
MS: LK1408. Cho em xin lớp Toán 11 online | SV nam | T3,5 19h30-21h | HP 380k/b | miễn phí
~~~

Phải cảnh báo về ý định xin lớp. Cả hai mẫu đều không được đánh dấu phù hợp. Nếu điều kiện cá nhân khác M03, kiểm tra thêm lý do trong từng thẻ.

## M05 · Ghi nhận qua nguồn Demo và kiểm tra trùng

1. Vào **Kết nối nguồn tin**, kiểm tra đang theo dõi nhóm Demo. Ghi lại các số **Đã xử lý**, **Phù hợp** và **Trùng**.
2. Bấm **Thử AI 6 lớp** một lần. Chờ hệ thống xử lý và bấm **Tải lại** nếu cần. Lần đầu với mẫu chưa ghi nhận, dự kiến có 1 tin nguồn chứa 6 lớp và 3 lớp phù hợp theo M03.
3. Trong **Lịch sử Bot** tìm các mã AI1401–AI1406, dùng **Trang tiếp** nếu cần. **Thông báo** chỉ dành cho lớp đủ điều kiện. Đặt điều kiện đẩy riêng trên điện thoại có thể giảm số thông báo thực tế.
4. Nhấn lại **Thử AI 6 lớp** từ cùng nhóm. Chỉ số trùng tăng và không xuất hiện thêm 6 bản ghi. Nếu đã thử trước đó, dùng bản ghi đang có cho M06. Không xóa dữ liệu để thử lại.

## M06 · Học từ lựa chọn của bạn

1. Mở **Lịch sử Bot → Bật học từ phản hồi**, đọc và xác nhận. Tính năng này tùy chọn, tách riêng Demo và PERSONAL. Việc bấm **Muốn nhận** hoặc **Bỏ qua** chỉ ghi đánh giá trên máy, không gửi tin và không đăng ký nhận lớp.
2. Trên AI1401 và AI1402 chọn **Muốn nhận**. Chờ giao diện cập nhật sau từng lần bấm. Khi chưa đủ 3 ví dụ tương tự, thẻ sẽ báo chưa đủ mẫu.
3. Trên AI1403 chọn **Bỏ qua**. Với bộ nhớ mới, kiểm tra có 2 muốn nhận, 1 bỏ qua và 3/200 đã lưu.
4. Trở lại **Phân tích tin → Mẫu AI 6 lớp → Phân tích**. Mở thẻ AI1401 và xem **Điểm sở thích**, số mẫu tương tự và các yếu tố như môn, lịch, học phí. Bấm **Ưu tiên điểm sở thích**. Các lớp bị loại phải giữ nguyên trạng thái. Bản ghi cũ trong lịch sử tự loại chính nó khỏi phép tính nên có thể chỉ còn 2/3 mẫu.
5. Đổi AI1403 sang **Muốn nhận**, phân tích lại như bước 4. Điểm sở thích của AI1401 phải tăng trong bộ dữ liệu mới. Tổng số phản hồi vẫn là 3. Thử **Gỡ đánh giá** rồi đánh giá lại để chuẩn bị M07.
6. AI1404 có lỗi tên môn và phí chưa chắc chắn. AI1406 bị loại. Hai thẻ này không được dùng làm ví dụ học. Không có thông báo đẩy mới do đánh giá.

## M07 · Khởi động lại, tạm dừng và xóa

1. Dừng Demo bằng Ctrl+C và chờ đóng hoàn toàn. Mở lại bằng lệnh M03, đăng nhập cùng tài khoản. **Lịch sử Bot** phải giữ lựa chọn trước đó. Nếu cần kiểm tra điểm, dùng lại M04.
2. Nhấn **Tạm dừng học**. Điểm sở thích và nút đánh giá sẽ ẩn, số phản hồi đã lưu vẫn còn. Bật lại học, kiểm tra số phản hồi được giữ nguyên.
3. Nếu muốn thử trên iPhone, thực hiện M08 trước khi xóa. Chỉ thử **Xóa phản hồi** trong Demo với dữ liệu có thể bỏ. Hủy ở lần xác nhận đầu để kiểm tra. Sau khi xác nhận xóa, kiểm tra số đánh giá về 0, học bị tắt và lịch sử lớp vẫn còn. Bản sao lưu đã tạo trước lúc xóa có thể vẫn chứa phản hồi cũ.
4. Khôi phục bộ lọc Demo ban đầu khi kiểm tra xong.

## M08 · Tùy chọn đánh giá từ iPhone

Dùng khi đã có Tailscale trên máy và iPhone. Dừng Demo cũ. Mở cửa sổ A và chạy

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
tailscale serve status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -PhonePush -SkipInstall
~~~

Nếu cổng HTTPS 8443 đang trống, chạy trong cửa sổ B

~~~powershell
tailscale serve --https=8443 http://127.0.0.1:3188
~~~

1. Trên PC vào **Điện thoại**. Dùng đúng URL riêng tư kết thúc bằng **:8443**. Dùng ứng dụng **Lớp Demo** trên màn hình chính iPhone. Nếu chưa ghép, mở URL bằng Safari, thêm vào màn hình chính rồi mở biểu tượng. Chọn **Tạo mã ghép** trên PC, nhập 8 chữ số vào ứng dụng và chọn **Ghép và bật thông báo**.
2. Trên PC bật học trong **Lịch sử Bot**. Vào **Điện thoại → Thiết bị của tôi → Quyền điện thoại**, chỉ cấp **Xem lịch sử và lý do lọc** rồi lưu. Tải lại điện thoại. Trong **Lớp → Tất cả lớp** phải xem được lịch sử nhưng chưa thấy điểm sở thích hay nút đánh giá.
3. Cấp thêm **Đánh giá lớp cho AI**, nhấn **Lưu quyền** và xác nhận. Mở lại ứng dụng. Tìm AI1401, chọn **Bỏ qua**, tải lại trang PC và đối chiếu. Thử **Muốn nhận** và **Gỡ đánh giá** trên iPhone. Trong **Sắp xếp** chọn **Điểm sở thích** nếu đã có đủ ví dụ tương tự. Kết quả sắp xếp chỉ áp dụng cho các lớp đã tải.
4. Thu hồi quyền đánh giá, giữ quyền xem và tải lại iPhone. Các nút phải biến mất. Điện thoại không có quyền bật học hoặc xóa toàn bộ bộ nhớ. Nếu hai thiết bị sửa cùng lúc, tải lại để lấy phiên bản mới trước khi thao tác tiếp.
5. Ctrl+C ở cửa sổ Serve thủ công và cửa sổ Demo khi xong. Không mở Dashboard 3088 hoặc PostgreSQL ra mạng, không dùng Funnel và không thay đổi cổng 443 của dịch vụ khác.

## M09 · Tùy chọn kiểm tra Zalo cá nhân thật

Phần này dùng thư viện Zalo cá nhân không chính thức, tài khoản có thể bị hạn chế. Chỉ thực hiện với nguồn được phép, nên dùng nhóm thử riêng có sự đồng ý. Chỉ thử thông báo thật sau khi đã kiểm tra ghép điện thoại của G15.11. Bỏ qua nếu muốn dùng Demo.

1. Dừng Demo và trình nền cũ. Với máy đã có hồ sơ PERSONAL, dùng chế độ thủ công dưới đây nếu muốn tiếp tục lưu phiên và dùng iPhone.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
tailscale serve status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -PhonePush -SkipInstall
~~~

2. Nếu cổng 9443 trống, mở cửa sổ B và chạy lệnh dưới. Nếu đã có đúng tuyến riêng thì giữ nguyên. Với trình chạy nền G15.12 đang quản lý tuyến, không chạy thêm bản thủ công song song.

~~~powershell
tailscale serve --https=9443 http://127.0.0.1:3189
~~~

3. Trên PC đăng nhập đúng Dashboard PERSONAL. Kiểm tra lịch sử cũ, bộ lọc, Worker và quyền điện thoại. Ứng dụng PERSONAL dùng **Lớp mới** trên cổng 9443. Bộ nhớ học Demo không chuyển sang PERSONAL. Nếu chỉ muốn xem kết quả phân tích, cứ để học tắt.
4. Trong **Kết nối nguồn tin**, chọn **Dùng phiên đã lưu** nếu có. Nếu phiên đã hết hạn, chỉ quét QR do chương trình trên máy của bạn hiển thị. Chọn riêng nhóm thử và **Bắt đầu theo dõi**. Kiểm tra trạng thái đang theo dõi.
5. Nhờ một tài khoản thử khác đã đồng ý gửi nội dung dưới đây trong nhóm thử riêng, thay mã mới mỗi lần kiểm thử. Tin tự gửi từ tài khoản theo dõi và tin nhắn riêng sẽ bị bỏ qua.

~~~text
MS: KT14521. Phụ huynh tìm gia sư Toán 11 onln | YC: SV nam | T3,5 19h30-21h | HPhí 360k mỗi buổi | PNL 0%
~~~

6. Đối chiếu kết quả với bộ lọc và lịch thật. Chỉ kỳ vọng thông báo trên iPhone nếu lớp phù hợp và thỏa điều kiện Push, thiết bị đang hoạt động, ngoài giờ yên lặng. Xem **Lịch sử Bot → Phân tích cục bộ**. Nếu tự nguyện bật học, kiểm tra lựa chọn và quyền như M06–M08. Đánh giá không được tạo tin nhắn hoặc hồ sơ nhận lớp.
7. Dừng theo dõi nhóm thử và khôi phục lựa chọn nhóm của bạn. Máy Windows phải còn chạy để nhận tin và xử lý. Nếu từng dùng tự khởi động G15.12, kiểm tra lại chính sách tự theo dõi sau khi đổi nhóm.

## Cách đọc kết quả và giới hạn

- Phân loại ý định dùng Naive Bayes với 54 câu mẫu tiếng Việt tự tạo, từ đơn, cặp từ và quy tắc ngữ cảnh. Mô hình có thể trả về chưa rõ ý định. Khi đó hệ thống tiếp tục xét các trường theo bộ lọc. Câu hỏi hoặc lời xin lớp nhận diện được sẽ cần kiểm tra.
- Bộ chuẩn hóa có danh sách từ viết tắt và lỗi chính tả thường gặp. Tối đa 12 tin, 12.000 ký tự và 24 kết quả theo môn mỗi lần. Văn bản thiếu dấu phân cách, bài đăng có nhiều điều kiện lồng nhau hoặc cách viết lạ có thể bị hiểu sai. Nên kiểm tra tin gốc, đặc biệt khi có yêu cầu đặt cọc. Bản này xử lý văn bản, chưa có OCR ảnh.
- Điểm phù hợp phản ánh các tiêu chí bộ lọc. Điểm sở thích là tham khảo riêng, không phải xác suất nhận được lớp. Mô hình so sánh tối đa 9 lớp gần nhất về đặc điểm, độ tương đồng tối thiểu 55%, cần ít nhất 3 ví dụ. Trọng số dựa trên môn, khối, hình thức, học phí, phí nhận lớp và lịch học. Những trường còn trống không tạo điểm tương đồng. Phản hồi không thay đổi quyết định, ngưỡng Push, nhóm cho phép hay cơ chế dừng khẩn cấp.
- Bộ nhớ học giữ tối đa 200 lựa chọn gần nhất trong từng không gian làm việc. Mỗi lựa chọn chỉ gồm mã quyết định nội bộ và nhãn đánh giá. Đặc điểm được đọc từ lịch sử trên máy. Không chuyển bài đăng sang API AI bên ngoài. Tính năng Web Push và kết nối Zalo vẫn cần mạng khi được sử dụng.
- Hồ sơ G15.8 tiếp tục dùng chung trình khởi động start-g158-local.ps1. Nhãn G15.8 ở tên không gian làm việc và phiên bản cấu trúc phân tích G15.9/G15.10 trong dữ liệu cũ là bình thường. Cập nhật không tự phân tích lại hay gửi thông báo cho lịch sử cũ.

## Khắc phục nhanh

| Hiện tượng | Cách xử lý |
|---|---|
| Partial G15.12/G15.13 hoặc preflight failed | Giữ thay đổi cục bộ. Kiểm tra thư mục gốc, git status --short và tên tệp xung đột. Không chạy git reset, git clean hoặc ép áp dụng bản vá. |
| Patch SHA-256 mismatch | Tải lại ZIP gốc, giải nén vào thư mục mới và dùng đúng trình cập nhật kèm theo. |
| START_DOCKER_DESKTOP hoặc DB_PORT_IN_USE_OR_RESERVED | Chờ Docker sẵn sàng, dừng đúng bản AutoTutor khác rồi thử lại. Nếu cần, chọn cổng trống bằng -DbPort 55496 khi chạy TestOnly. Không dùng docker compose down -v. |
| Chưa thấy bảng AI trên Dashboard | Xem cửa sổ chạy có G15.14 DEMO READY hoặc PERSONAL QR READY, tải lại bằng Ctrl+F5 và kiểm tra đúng hồ sơ. Trên iPhone đóng hoàn toàn rồi mở lại ứng dụng để cập nhật. |
| Chưa đủ mẫu | Đánh giá thêm các lớp đủ dữ liệu có môn, hình thức và lịch tương tự. Bản ghi tự loại phiếu của chính mình. |
| Lỗi migration hoặc sao lưu | Dừng và giữ nguyên volume cùng bản .zatbak đã xác minh. Kiểm tra dung lượng đĩa và lỗi đầu tiên. Không xóa hồ sơ hoặc tạo chủ sở hữu mới đè dữ liệu. |
