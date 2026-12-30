# G15.9 • Phân tích tin gia sư và chống trùng

Áp dụng trên Windows đã chạy G15.8 và bản sửa Docker Compose. Giữ nguyên thư mục dự án, tài khoản Windows, mật khẩu, hồ sơ DEMO và PERSONAL. G15.9 tiếp tục dùng **start-g158-local.ps1**. Không có thay đổi lược đồ cơ sở dữ liệu hay thư viện phải cài mới.

## I01 • Trước khi cập nhật

1. Khi Dashboard còn mở, vào **Kết nối nguồn tin → Sao lưu ngay** trên hồ sơ đang dùng, chờ hiện giờ sao lưu mới. Giữ bản sao ở nơi riêng tư. Tệp sao lưu dữ liệu và phiên Zalo là hai phần riêng.
2. Dừng bằng **Ctrl+C** trong cửa sổ chạy ứng dụng. Chờ PowerShell trả về dấu nhắc. Để Docker Desktop chạy ở chế độ Linux containers. Không xóa volume, hồ sơ, khóa hoặc phiên.
3. Dùng đúng tài khoản Windows đã chạy H13. Mở PowerShell và kiểm tra dự án. Các tệp đã chỉnh sửa từ những bản vá trước có thể vẫn xuất hiện trong Git. Giữ nguyên chúng.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
git status --short
node -v
docker compose version
docker info --format '{{.OSType}}'
Test-Path .\scripts\start-g158-local.ps1
~~~

Cần Node 22.x từ 22.13, Docker hiển thị linux và Test-Path trả về True. Nếu dự án có thay đổi riêng quan trọng, lưu một bản sao của phần mã đó trước khi tiếp tục.

## I02 • Cập nhật bằng ZIP

Chỉ cần chọn một cách cập nhật. Với ZIP nằm trong Downloads, chạy cả khối dưới đây. Nếu đã giải nén, thay $out bằng đường dẫn thực tế đến thư mục chứa Update-G159.ps1 và bỏ qua lệnh Expand-Archive.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G159.zip'
$out = Join-Path $env:TEMP ('BOT-ZALO-G159-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
powershell -NoProfile -ExecutionPolicy Bypass -File "$out\Update-G159.ps1" -Project "$PWD"
~~~

Script đối chiếu SHA-256 của patch, kiểm tra các khóa đang mở và khả năng áp dụng trước khi ghi. Khi phát hiện bản đã áp dụng, script chỉ kiểm tra ngược, không gỡ bản vá. Mặc định script tự chạy I03. Thêm -CheckOnly nếu chỉ muốn kiểm tra trước, hoặc -SkipTest để tự chạy I03 sau cập nhật. Không cần tải tệp patch riêng khi đã có ZIP.

Nếu chỉ tải patch, chạy cách thủ công này trên bản G15.8 có hotfix Windows rồi làm I03.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$p = Join-Path $HOME 'Downloads\BOT-ZALO-G159-Analysis.patch'
git apply --check -- "$p"
if ($LASTEXITCODE -ne 0) { throw 'Dung lai vi patch khong khop.' }
git apply -- "$p"
if ($LASTEXITCODE -ne 0) { throw 'Git apply failed' }
~~~

## I03 • Kiểm thử tự động

Nếu ZIP đã báo **G15.9 UPDATE AND TESTS PASS**, chuyển đến I04. Lệnh chạy lại độc lập khi cần là

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

Test dùng dữ liệu Demo tạm, không đăng nhập Zalo. Trên Windows với đủ bản sửa G15.8, dự kiến 39 bài kiểm thử, gồm 20 bài G15.9. Đợi chạy xong cả phần cơ sở dữ liệu. Kiểm tra số fail bằng 0 và các dòng sau.

~~~text
G15.9 MULTI-POST, SCORING, INBOX AND CROSS-GROUP DEDUP PASS
G15.8 PERSISTENCE TEST PASS (isolated, no Zalo login)
G15.9 ANALYSIS TEST PASS (isolated, no Zalo login)
~~~

## I04 • Mở Demo và chuẩn bị bộ lọc

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Đợi **G15.9 DEMO READY**. Mở [Dashboard](http://127.0.0.1:3088) rồi nhấn Ctrl+F5. Đăng nhập bằng owner@autotutor.local và mật khẩu DEMO đã đặt ở G15.8. Nếu ứng dụng đòi tạo hồ sơ mới bất ngờ, dừng và kiểm tra tài khoản Windows cùng chế độ đang chọn.
2. Vào **Bot & bộ lọc**. Nếu từng dừng Worker ở H11, nhấn **Bật Worker**, xác nhận, rồi **Bật Bot** nếu đang tắt. Khi thấy **Dừng Worker** và **Tắt Bot** thì cả hai đã bật.
3. Chỉ áp dụng các giá trị mẫu ở DEMO. Ghi lại giá trị đang dùng trước khi thay đổi.

| Trường | Giá trị mẫu |
| --- | --- |
| Môn, Khối | Toan, 11 ở hai ô tương ứng |
| Đối tượng SV/GV, Giới tính, Kinh nghiệm (năm) | SV, Nam, 2 |
| ONLINE/OFFLINE | ONLINE |
| Tối thiểu/buổi | 270000 hoặc giữ 333000 từ H11 |
| Tối thiểu/giờ, Tối thiểu/tháng | 0 ở cả hai ô |
| ID người gửi | Dấu - nếu Demo không cần giới hạn người gửi |

4. Bấm **Lưu bộ lọc** và xác nhận. Đảm bảo lịch trống cả thứ Hai và thứ Tư từ 19:30 đến 21:00 trong 28 ngày tính từ ngày mai, kể cả khoảng nghỉ giữa các lớp.
5. Vào **Kết nối nguồn tin → Mở danh sách mẫu**. Chọn một nhóm mẫu rồi **Bắt đầu theo dõi**. Đợi **Đang theo dõi**. Việc này cấu hình nguồn để mô phỏng cũng được đối chiếu đúng bộ lọc. Không nhập tên nhóm vào ô ID.
6. Ghi lại số kết quả và thông báo hiện có để so sánh sau mỗi bước.

## I05 • Phân tích thử một tin có ba lớp

Vào **Phân tích tin → Mẫu 3 lớp → Phân tích**. Giữ nguyên hai ID gợi ý. Kết quả là **3 tin lớp · 3 kết quả** với hồ sơ I04. Thẻ được xếp theo trạng thái.

| Mã lớp | Kết quả | Điểm | Giải thích |
| --- | --- | --- | --- |
| GS15901 | Phù hợp | 100/100 | 350.000 đ/buổi, miễn phí, lịch phù hợp |
| GS15903 | Cần xem lại | 90/100 | 3,5 triệu cho 10 buổi tương đương 350.000 đ/buổi, chưa xác nhận phí |
| GS15902 | Đã loại | 80/100 | 100.000 đ/buổi thấp hơn ngưỡng |

1. Bấm từng nút lọc. Mỗi trạng thái hiện một thẻ. Bấm **Tất cả (3)** để xem lại.
2. Tại GS15901, bấm **Tạo nháp phản hồi**, xác nhận. Kiểm tra mã và lịch trong nháp. Không có thao tác gửi ra Zalo. GS15902 và GS15903 trong mẫu này không có nút tạo nháp.
3. Bấm **Mẫu trực tiếp**, xác nhận thay nội dung, bấm **Phân tích**. Kiểm tra Quận 10, GV nữ, 3 năm kinh nghiệm và 250.000 đ/giờ. Với hồ sơ I04, lớp này bị loại.
4. Kiểm tra **Lịch sử Bot** và **Thông báo**. Việc phân tích thử không thêm bản ghi. Có thể thử dán một tin đã ẩn thông tin cá nhân, bắt đầu mỗi lớp bằng một mã riêng trên dòng mới.

## I06 • Kiểm tra xử lý, lưu và chống trùng

1. Quay lại **Kết nối nguồn tin**. Khi thấy **Đang theo dõi**, bấm **Thử tin 3 lớp** một lần và chờ số liệu cập nhật. Nút này chỉ có trong Demo G15.9 khi đang theo dõi.
2. Lần đầu với các mã mới, **Đã xử lý** tăng 1 vì chỉ nhận một tin. **Phù hợp** tăng 1. **Lịch sử Bot** có thêm 3 kết quả. **Thông báo** có thêm một mục gồm GS15901 và GS15903. GS15902 chỉ nằm trong lịch sử. Có thể bấm **Đánh dấu đã đọc**.
3. Giữ nguyên nhóm và bấm lại **Thử tin 3 lớp**. **Trùng** tăng 1, lịch sử và thông báo không tăng. Nếu đã dùng mẫu trước đây, có thể gặp kết quả trùng ngay lần đầu.
4. Dừng bằng Ctrl+C, mở lại Demo như I04. Xác nhận bộ lọc, lựa chọn nhóm, lịch sử, điểm và trạng thái đã đọc được giữ lại. Bộ đếm kết nối bắt đầu lại. Bấm **Bắt đầu theo dõi** khi muốn nhận tin mới.
5. Kết thúc Demo bằng Ctrl+C trước khi chuyển chế độ.

## I07 • Kiểm tra trên tài khoản cá nhân đã qua H13

Chỉ thực hiện khi I03 đến I06 đạt. Kết nối cá nhân dùng thư viện không chính thức, có rủi ro tài khoản bị hạn chế. Dùng tài khoản của mình và nhóm thử có sự đồng ý. Không gửi QR, cookie, tệp phiên, mật khẩu, khóa khôi phục hay nội dung nhóm riêng tư khi báo lỗi.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -SkipInstall
~~~

1. Đợi **G15.9 PERSONAL QR READY**, mở [Dashboard](http://127.0.0.1:3088), nhấn Ctrl+F5 và dùng mật khẩu PERSONAL cũ. Kiểm tra lịch dạy, bộ lọc cùng lịch sử. Không thay hồ sơ cá nhân bằng bộ lọc Demo.
2. Vào **Kết nối nguồn tin → Dùng phiên đã lưu**. Nếu phiên hết hạn, tạo QR mới trên máy, quét và xác nhận đúng thiết bị. Chọn hai nhóm thử A và B được phép, nhấn **Bắt đầu theo dõi**. Nếu chỉ có một nhóm, kiểm tra lặp cùng nhóm và để phần liên nhóm chờ kiểm tra.
3. Bấm **Bật báo trên máy**, cho phép trình duyệt hiển thị thông báo và giữ trang **Kết nối nguồn tin** mở. Chờ trạng thái **Đang theo dõi**. Dùng **Phân tích tin** để dự đoán kết quả theo hồ sơ thực nếu cần, sau đó quay lại trang kết nối.
4. Nhờ một thành viên khác gửi văn bản mẫu vào nhóm A. Dùng mã chưa từng thử. Nếu hồ sơ khác I04, chọn môn, lịch và giá phù hợp trước khi thử.

~~~text
GS15981. Toán 11
Online
Yêu cầu: SV nam 2 năm kinh nghiệm
Lịch: 2b/tuần 90p/b, T2,4 tối 7h30
HP: 350k/b
Phí: 0%
~~~

5. Đợi tin đầu tiên có kết quả. Nếu phù hợp, kiểm tra cảnh báo trên máy, lịch sử và thông báo. Nhờ người đó gửi lại nguyên văn vào nhóm B. **Trùng** tăng, không thêm quyết định hoặc cảnh báo. Cùng mã mới của G15.9 nhưng đổi 350k thành 380k phải được đánh giá riêng.
6. Tin tự gửi, tin riêng và tin từ nhóm chưa chọn không được tạo kết quả. Bấm **Dừng theo dõi**, dùng một mã mới khác và xác nhận không phát sinh kết quả trong lúc dừng.
7. Tạo bản sao thủ công, thoát bằng Ctrl+C. Chạy lại đúng lệnh PERSONAL. Kiểm tra lịch sử còn nguyên, nhóm đã lưu còn được chọn nếu vẫn là thành viên. Phiên Zalo được dùng lại khi còn hiệu lực. Việc theo dõi chỉ bắt đầu sau khi chủ động bật lại.

## Điểm số và giới hạn

- Hệ thống phân tích văn bản bằng quy tắc tiếng Việt trên máy. Hỗ trợ một số cách viết tắt, lỗi gõ phổ biến, lịch, học phí, phí và điều kiện gia sư. Không dùng dịch vụ AI bên ngoài, không đọc ảnh hay tự gửi tin.
- Bộ phân tích xử lý tối đa 12.000 ký tự, 12 tin lớp và 24 kết quả theo môn mỗi lần. Với tin dài hơn, chia nhỏ trước khi thử. Tin nhóm còn phải qua bộ lọc nguồn và định dạng. Tin không nhận ra môn có thể bị bỏ qua.
- Điểm gồm môn và khối 20, hồ sơ 15, hình thức và khu vực 10, lịch 25, học phí 20, phí nhận lớp 10. Mỗi nhóm tiêu chí có vấn đề mất số điểm tương ứng. Nguồn bị chặn, Bot tắt hoặc lớp đã chốt được 0 điểm. Kết quả lọc quyết định có cảnh báo hay không. Điểm cao vẫn có thể bị loại do vi phạm một điều kiện bắt buộc.
- Lớp trực tiếp cần xem xét di chuyển. Học phí tháng không được tự chia theo số buổi giả định. Nếu thiếu phí, cần xác nhận lại. Chỉ lớp phù hợp mới phát cảnh báo trên máy khi người dùng cho phép. Chưa có push iPhone nền.
- Chống trùng liên nhóm áp dụng trong cùng Workspace cho dữ liệu Demo và cá nhân mới có mã, một môn, khối, lịch, hình thức, giá và phí rõ ràng. Tin thiếu điều kiện được so theo nội dung từng nhóm. Tránh thử liên nhóm với cả mẫu ba lớp vì GS15903 thiếu phí.
- Bản ghi G15.8 giữ khóa chống trùng cũ theo nhóm, mã và môn. Lịch sử cũ không được tự tính điểm lại. Bản cập nhật không đọc lại các tin Zalo trước khi bật theo dõi.

## Khi có lỗi

| Hiện tượng | Cách xử lý |
| --- | --- |
| CHECK FAILED, patch does not apply | Dừng cập nhật. Ghi lại đường dẫn file lỗi, kiểm tra đúng thư mục G15.8 và hotfix. Không ép áp dụng, không xóa thay đổi cục bộ. |
| UPDATE OK rồi test lỗi | Mã đã cập nhật. Khắc phục lỗi và chạy lại I03. |
| Thiếu thư viện hoặc lỗi build do thiếu gói | Dừng các tiến trình dự án. Chạy lại I03 bỏ -SkipInstall để cài lại theo lockfile. |
| DOCKER_COMPOSE_UNAVAILABLE, lỗi cổng | Kiểm tra Docker Desktop, docker compose version và bản sửa Compose. Dừng phiên đang dùng cổng hoặc thêm -DbPort 55492 nếu cổng này trống. |
| Thiếu nút thử | Kiểm tra có dòng G15.9 DEMO READY, nhấn Ctrl+F5 và bắt đầu theo dõi một nhóm mẫu. |
| Cả 3 lớp đều bị loại | Đọc lý do trên thẻ. Kiểm tra Worker, Bot, nguồn được chọn, người gửi, lịch bận và mức học phí ở I04. |
| Không hiện thông báo máy | Kiểm tra lịch sử trước. Chỉ kết quả phù hợp mới có cảnh báo. Kiểm tra quyền trình duyệt, thông báo Windows và giữ trang kết nối mở. |

Khi cần đối chiếu, ghi lại bước I01–I07, trạng thái hoặc mã lỗi đã ẩn dữ liệu cá nhân và các dòng tổng kết PASS/FAIL.
