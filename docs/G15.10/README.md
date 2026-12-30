# G15.10 • Hồ sơ nhận lớp, thu nhập và di chuyển

Bản cập nhật dành cho máy Windows đã cài mã G15.9. Nếu lần trước đã hiện **G15.9 UPDATE OK**, 39/39 test PASS rồi dừng ở DB_PORT_IN_USE_OR_RESERVED, có thể cài trực tiếp bản này. J02 sẽ kiểm tra lại cả G15.8 và G15.9.

## J01 • Sao lưu và cập nhật

1. Nếu Dashboard đang chạy, mở **Kết nối nguồn tin → Sao lưu ngay** và chờ thấy giờ sao lưu mới. Dừng bằng **Ctrl+C** tại PowerShell. Nếu ứng dụng đã dừng do lỗi cổng, giữ nguyên các tệp và bản sao lưu hiện có.
2. Chạy bằng tài khoản Windows đã dùng ở H13. Mở Docker Desktop ở chế độ Linux containers. Giữ nguyên thư mục dự án, thư mục AutoTutor và các volume dữ liệu. Không chạy các lệnh xóa volume hoặc đặt lại Git.
3. Tải **BOT-ZALO-G1510.zip** về Downloads. Mở PowerShell và chạy trọn khối sau.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1510.zip'
$out = Join-Path $env:TEMP ('BOT-ZALO-G1510-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
powershell -NoProfile -ExecutionPolicy Bypass -File "$out\Update-G1510.ps1" -Project "$PWD"
~~~

Script kiểm tra SHA-256, mã G15.9, hotfix Compose, khóa hồ sơ và khả năng áp dụng patch. Script cập nhật mã khi phù hợp, sau đó tự chạy J02. Dùng tham số -CheckOnly để chỉ kiểm tra, hoặc -SkipTest để tự chạy J02. Nếu tải về nơi khác, đổi đường dẫn ở dòng $zip. Không áp dụng patch lần nữa sau khi dùng ZIP.

Nếu chỉ tải tệp patch, thay toàn bộ cách cài ZIP bằng các lệnh dưới đây, sau đó tự chạy J02.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$p = Join-Path $HOME 'Downloads\BOT-ZALO-G1510-Advanced.patch'
git apply --check -- "$p"
if ($LASTEXITCODE -ne 0) { throw 'Patch khong khop. Kiem tra G15.9 va cac thay doi cuc bo.' }
git apply -- "$p"
if ($LASTEXITCODE -ne 0) { throw 'Git apply failed' }
~~~

## J02 • Chạy kiểm thử tự động

Script ZIP thực hiện bước này. Để chạy lại khi cần, dùng

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

Trên Windows, dự kiến 68 bài kiểm thử gồm 39 bài cũ và 29 bài mới. Sau phần này còn có kiểm tra database. Chờ chạy hết và đối chiếu các dòng sau.

~~~text
G15.9 MULTI-POST, SCORING, INBOX AND CROSS-GROUP DEDUP PASS
G15.10 PROFILES, NET PAY, COMMUTE, DEMO, DEDUP AND RESTART PASS
G15.8 PERSISTENCE TEST PASS (isolated, no Zalo login)
G15.9 ANALYSIS TEST PASS (isolated, no Zalo login)
G15.10 ADVANCED TEST PASS (isolated, no Zalo login)
~~~

Khi chạy qua ZIP, cuối cùng sẽ có **G15.10 UPDATE AND TESTS PASS**. Dòng ExperimentalWarning về Type Stripping không phải lỗi kiểm thử.

**Cổng Windows.** Mặc định dùng 55482. Nếu Docker báo cổng đang bận hoặc bị dành riêng, chương trình lần lượt thử 15482, 25482, 35482 và 45482, bỏ qua cổng Web. Mỗi lần thử giữ cùng volume, chỉ ánh xạ PostgreSQL tại 127.0.0.1. Dòng “DB using alternate local port” báo cổng được chọn. Tham số -DbPort cố định đúng một cổng và tắt chuyển tự động. Các loại lỗi khác vẫn được báo riêng.

## J03 • Khởi động Demo và kiểm tra tương thích

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Chờ **G15.10 DEMO READY**. Mở [Dashboard](http://127.0.0.1:3088), nhấn Ctrl+F5. Dùng owner@autotutor.local và mật khẩu DEMO cũ. Tên Workspace có thể vẫn ghi G15.8 vì đó là hồ sơ lưu trữ đã có.
2. Nếu hệ thống hỏi tạo hồ sơ mới bất ngờ, dừng và kiểm tra lại tài khoản Windows cùng chế độ DEMO hoặc PERSONAL.
3. Vào **Bot & bộ lọc**. Với Demo, bật Worker và Bot nếu đang tắt. Đặt đối tượng SV, giới tính Nam, kinh nghiệm 2 năm, môn Toan, khối 11, hình thức ONLINE, tối thiểu/buổi 270000 hoặc 333000, theo giờ và tháng là 0. Để dấu - ở ID người gửi nếu không giới hạn. Lưu và xác nhận.
4. Vào **Kết nối nguồn tin → Mở danh sách mẫu**. Chọn một nhóm rồi **Bắt đầu theo dõi**. Cần lịch trống vào thứ Hai, thứ Tư từ 19:30 đến 21:00 trong 28 ngày tới, đủ thời gian nghỉ trước và sau buổi dạy.
5. Khi bộ lọc nâng cao chưa bật, chọn **Phân tích tin → Mẫu 3 lớp → Phân tích**. Ba kết quả cũ cần lần lượt có GS15901 phù hợp, GS15903 cần xem lại và GS15902 bị loại. Thử mô phỏng không ghi lịch sử.
6. Nếu chưa thử I06, quay lại **Kết nối nguồn tin**, nhấn **Thử tin 3 lớp** hai lần cách nhau vài giây. Lần thứ hai phải tăng bộ đếm trùng. Nếu đã dùng mẫu trước, cả hai lần có thể đều trùng.

## J04 • Tạo nhiều hồ sơ

1. Vào **Hồ sơ nâng cao → Dùng mẫu 2 hồ sơ**, xác nhận. Chỉ dùng mẫu trong Demo vì khi lưu sẽ thay cấu hình nâng cao đang có.
2. Chọn **Toán trực tuyến**. Kiểm tra Toán 11, học online, 250.000 đ/buổi và một ngưỡng riêng 330.000 đ/buổi. Ngưỡng hiệu lực là 330.000 đ.
3. Chọn **Dạy gần nhà**. Kiểm tra giới hạn 6 km một chiều, tối thiểu 320.000 đ/buổi trước phí, thực nhận từ 300.000 đ/buổi.
4. Thử **Nhân bản hồ sơ**, đổi tên rồi **Xóa hồ sơ** vừa nhân bản. Còn hai hồ sơ đang bật.
5. Chọn **Di chuyển**. Kiểm tra chi phí 2.000 đ/km, dự phòng 10 phút, Quận 10 cách 4 km đi 20 phút, Quận 1 cách 9 km đi 35 phút. Giữa hai khu vực có tuyến 25 phút.
6. Chọn **Nguồn tin**. Kiểm tra Sao Mai được ưu tiên, Mẫu Chặn bị loại.
7. Bật **Bật bộ lọc nâng cao** nếu chưa bật. Chọn **Lưu bộ lọc nâng cao** và xác nhận. Tải lại, đảm bảo vẫn thấy hai hồ sơ.

Có thể tạo tối đa 8 hồ sơ, mỗi hồ sơ có 32 ngưỡng riêng. Chỉ những hồ sơ được bật mới tham gia. Vai trò, giới tính, kinh nghiệm, danh sách nhóm và người gửi dùng chung với **Bot & bộ lọc**. Các trường môn, khối, hình thức, ngưỡng tiền và phí lấy từ từng hồ sơ nâng cao. Tắt bộ lọc nâng cao rồi lưu để dùng lại cấu hình cơ bản mà vẫn giữ danh sách hồ sơ.

## J05 • Kiểm tra mẫu năm lớp

Vào **Phân tích tin → Mẫu 5 lớp nâng cao → Phân tích**. Giữ hai mã nguồn được gợi ý. Với cấu hình J03–J04, kiểm tra theo mã lớp.

| Mã | Kết quả | Lý do hoặc số tiền |
| --- | --- | --- |
| GS15102 | Phù hợp | Trực tuyến, thực nhận 360.000 đ/buổi |
| GS15101 | Phù hợp | Tại Quận 10, thực nhận 304.000 đ/buổi |
| GS15105 | Cần xem lại | Thiếu phí, chưa kết luận số tiền thực nhận |
| GS15103 | Đã loại | Quận 1 cách 9 km vượt giới hạn 6 km |
| GS15104 | Đã loại | 300.000 đ/buổi thấp hơn mức 330.000 đ của Toán 11 |

Mở **Cách tính thu nhập và điều kiện** ở GS15101. Đối chiếu công thức

- Phí phân bổ kỳ đầu bằng 400.000 × 20% = 80.000 đ.
- Tiền đi lại khứ hồi bằng 4 × 2 × 2.000 = 16.000 đ.
- Thực nhận dự kiến bằng 400.000 − 80.000 − 16.000 = **304.000 đ/buổi**.
- Thời gian dạy và đi lại là 90 + 2 × 20 = 130 phút. Thu nhập theo giờ khoảng 140.307 đ.
- Nếu dạy đủ 8 buổi trong 28 ngày đầu, dự kiến còn 2.432.000 đ.

Phí phần trăm được phân bổ để so sánh các lớp trong kỳ đầu. Xác minh cách trung tâm tính phí trước khi đăng ký. Đây là ước tính, không tự ghi sổ thu chi. Với lương tháng, hệ thống chỉ trừ phí nhận lớp theo tỷ lệ đã biết, chưa trừ đi lại theo buổi. Không tự suy ra số buổi mỗi tháng.

## J06 • Kiểm tra ngưỡng và nguồn

1. Trong **Phân tích tin**, thay duy nhất dòng đầu “Trung tâm: Sao Mai” thành “Trung tâm: Mẫu Chặn” và phân tích lại. Cả năm lớp phải bị loại, không có nút tạo nháp. Tải lại mẫu để hoàn nguyên.
2. Trong hồ sơ Dạy gần nhà, nâng thực nhận tối thiểu thành 305000, lưu rồi phân tích lại. GS15101 phải bị loại. Đổi về 300000 rồi lưu.
3. Ở mục **Nguồn tin**, có thể thêm nguồn theo nhóm đã chọn, mã người đăng đã ẩn danh hoặc tên trung tâm. Xóa quy tắc thử sau khi kiểm tra. Không dùng số điện thoại cá nhân.
4. Với tin văn bản, tên trung tâm cần xuất hiện rõ ở dòng riêng, chẳng hạn “Trung tâm: Sao Mai” hoặc “TTGS: Sao Mai”. Nếu trung tâm không ghi tên, chọn nguồn theo nhóm hoặc mã người đăng.
5. Khi cùng trạng thái và điểm, nguồn ưu tiên được xếp trước rồi áp dụng tiêu chí thu nhập theo giờ, đường đi hoặc phí. Ưu tiên không vượt qua điều kiện loại. Tin từ nguồn bị chặn được lưu với lý do riêng, không cản việc đánh giá cùng lớp từ nguồn được phép.

## J07 • Lịch dạy và thời gian chuyển lớp

- Tại **Hồ sơ nâng cao → Di chuyển**, khai báo tên khu vực như trên tin tuyển, số km và phút từ nhà đến khu vực. Mỗi khu vực có một ước tính. Độ chính xác phụ thuộc số liệu bạn nhập. Bản này không gửi địa chỉ lên dịch vụ bản đồ, không đo GPS và không cập nhật kẹt xe.
- Gán vị trí cho các lớp có sẵn tại **Vị trí lớp đang dạy**. Chọn **Trực tuyến tại nhà** nếu dạy online. Nếu chưa có lớp, phần này sẽ trống. J02 đã tự tạo lớp tạm để thử cả tình huống này.
- Nhập số phút đi giữa hai khu vực tại **Giữa hai khu vực**. Tuyến được dùng cho cả hai chiều. Có thể thêm tuyến cho hai lớp trong cùng quận. Nếu thiếu tuyến, hệ thống cộng thời gian từ lớp cũ về nhà và từ nhà đến lớp mới.
- Khi xét lịch trong 28 ngày tính từ ngày mai, thời gian cần có bằng số lớn hơn giữa khoảng nghỉ tối thiểu của lịch và thời gian di chuyển cộng dự phòng. Hệ thống xét cả lớp trước lẫn lớp sau, kể cả ngày liền kề. Các buổi đã được đánh dấu nghỉ không chặn lịch. Lịch dạy bù tuân theo thiết lập lịch hiện có.
- Ví dụ có lớp thứ Hai tại Quận 1 kết thúc 18:56. Lớp mới GS15101 ở Quận 10 lúc 19:30. Khoảng trống 34 phút, tuyến 25 phút cộng 10 phút dự phòng cần 35 phút. Kết quả bị loại. Nếu lớp cũ kết thúc 18:55 và khoảng nghỉ lịch là 30 phút, vừa đủ chuyển lớp.
- Lịch bận được tính như xuất phát từ nhà. Với vị trí lớp liền kề chưa gán hoặc khu vực tin đăng chưa rõ, xem lý do **Cần xem lại**. Phần thu nhập dùng chi phí khứ hồi từ nhà. Phần lịch dùng tuyến giữa hai lớp khi có.

## J08 • Ghi kết quả và chống trùng

1. Giữ cấu hình mẫu ở J04 và lịch trống theo J03. Vào **Kết nối nguồn tin**, kiểm tra trạng thái Đang theo dõi, bấm **Thử 5 lớp nâng cao** một lần. Nút này chỉ xuất hiện trong Demo đang theo dõi.
2. Với bộ mã mới, Đã xử lý tăng 1 vì chỉ có một tin nhắn. Phù hợp tăng 2. **Lịch sử Bot** có 5 kết quả mới, **Thông báo** có một mục mới gồm 2 lớp phù hợp và 1 lớp cần xem lại.
3. Gửi lại cùng mẫu từ cùng nhóm. Trùng tăng 1, không tạo thêm kết quả hoặc thông báo. Nếu đã thử từ trước, lần đầu cũng có thể trùng. Đổi bộ lọc không tính lại lịch sử cũ. Dùng **Phân tích tin** để so lại cùng văn bản.
4. Tắt bằng Ctrl+C, chạy lại Demo. Xác nhận các hồ sơ, ngưỡng, nơi dạy, lịch sử và số tiền còn nguyên. Bấm Bắt đầu theo dõi để nhận tin mới. Tắt Demo trước J09.

## J09 • Dùng với tài khoản cá nhân sau khi Demo đạt

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -SkipInstall
~~~

1. Chờ **G15.10 PERSONAL QR READY**, mở lại [Dashboard](http://127.0.0.1:3088). Dùng mật khẩu PERSONAL cũ. DEMO và PERSONAL có hồ sơ độc lập. Kết nối cá nhân vẫn sử dụng thư viện không chính thức, có rủi ro tài khoản bị hạn chế.
2. Kiểm tra lịch, nhóm, bộ lọc và lịch sử. Tại **Hồ sơ nâng cao**, tạo hồ sơ theo nhu cầu của chính bạn. Không ghi đè bằng dữ liệu mẫu của Demo. Nhấn **Lưu bộ lọc nâng cao** và kiểm tra lại sau khi tải trang.
3. Vào **Kết nối nguồn tin → Dùng phiên đã lưu**. Nếu phiên hết hạn, tạo QR mới trên máy cá nhân và kiểm tra thiết bị trước khi xác nhận. Chỉ chọn nhóm thử được phép xử lý. Bật Bot và Worker nếu đang tắt. Bấm **Bắt đầu theo dõi**, sau đó **Bật báo trên máy** và giữ trang kết nối mở.
4. Thử trước bằng **Phân tích tin**. Chỉnh tin bên dưới cho phù hợp hồ sơ và lịch của bạn. Mỗi lần thử mới dùng mã lớp chưa từng ghi nhận.
5. Nhờ một thành viên khác gửi cùng văn bản vào nhóm thử sau khi thấy Đang theo dõi. Tin do chính tài khoản kết nối gửi sẽ bị bỏ qua.

~~~text
Trung tâm: Sao Mai
GS15181. Toán 11
Trực tiếp
ĐC: Quận 10
Yêu cầu: SV nam 2 năm kinh nghiệm
Lịch: T2,T4 19h30-21h
HP: 400k/b
Phí 20%
~~~

6. So sánh hồ sơ được chọn, tiền sau phí, quãng đường, lý do và trạng thái với kết quả mô phỏng. Đảm bảo nguồn thử có cùng chính sách và người đăng được phép. Thử lặp một lớp có mã, một môn và điều kiện rõ ràng ở nhóm thứ hai đã được phép. Khi cả hai nguồn đều hợp lệ, tin lặp không tạo thêm thông báo.
7. Kiểm tra dừng theo dõi và mở lại như H13. Xác nhận hồ sơ còn nguyên, việc theo dõi chỉ khởi động khi chủ động bật lại. G15.10 không tự gửi phản hồi, không cung cấp push nền iPhone.

## Xử lý lỗi và bảo vệ dữ liệu

| Dấu hiệu | Việc cần làm |
| --- | --- |
| CHECK FAILED | Giữ nguyên các thay đổi hiện tại. Kiểm tra đúng thư mục G15.9 và đường dẫn tệp mà Git báo lỗi. Không ép áp dụng. |
| UPDATE OK rồi test lỗi | Mã đã cập nhật. Khắc phục nguyên nhân rồi chạy riêng J02. |
| DB_PORT_IN_USE_OR_RESERVED | Nếu đang dùng -DbPort, bỏ tham số đó để bật chuyển cổng. Nếu đã hết các cổng dự phòng, xem danh sách cổng bên dưới rồi chọn một cổng trống. |
| Thiếu thư viện | Đóng tiến trình của dự án, chạy J02 bỏ -SkipInstall. |
| Không thấy Hồ sơ nâng cao | Kiểm tra dòng READY của G15.10, chọn Workspace cá nhân rồi nhấn Ctrl+F5. |
| Kết quả khác mẫu | Đọc lý do từng thẻ. Kiểm tra nguồn, hồ sơ đang bật, giới tính, vai trò, năm kinh nghiệm, lịch bận, phí và mức tiền. |
| Không lưu được hồ sơ | Kiểm tra tên trùng, vùng đã gán, ngưỡng ngoài phạm vi hoặc cấu hình vừa đổi từ cửa sổ khác. |
| Muốn quay lại bộ lọc cũ | Bỏ chọn Bật bộ lọc nâng cao và lưu lại. Không cần hạ phiên bản mã hoặc phục hồi database. |

~~~powershell
docker compose version
docker ps --format "table {{.Names}}\t{{.Ports}}"
netsh interface ipv4 show excludedportrange protocol=tcp
~~~

Nếu cần chỉ định cổng trống, ví dụ 16482, thêm -DbPort 16482 sau lệnh ở J02, J03 hoặc J09. Địa chỉ Web mặc định vẫn là http://127.0.0.1:3088.

Bản cập nhật dùng lại trường cấu hình JSON đã có. Dữ liệu cũ giữ nguyên. Sau khi lưu cấu hình G15.10, mã G15.9 cũ có thể từ chối trường mới. Muốn tắt tính năng, dùng công tắc trên giao diện G15.10. Không chia sẻ mật khẩu, khóa khôi phục, tệp phiên, QR, tên học sinh, địa chỉ cụ thể hoặc tin nhắn riêng tư khi báo lỗi.
