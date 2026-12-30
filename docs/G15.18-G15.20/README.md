# AutoTutor · BOT ZALO · G15.18 – G15.20

Hướng dẫn Windows ngày 26/12/2026. Bản nâng cấp dành cho dự án G15.17 đã chạy thành công. Thực hiện P01–P03 để cập nhật, P04–P12 để kiểm thử Demo, P13 để kiểm tra hồ sơ cá nhân.

| Tính năng | Nơi mở trên PC | Kết quả |
| --- | --- | --- |
| G15.18 | Cơ hội nhận lớp | Học từ kết quả đăng ký đã xác nhận, kèm số mẫu và khoảng tham khảo |
| G15.19 | Bản đồ di chuyển | Ghim khu vực, tra đường ô tô, lưu chặng và ghi phút đi thực tế mỗi chiều |
| G15.20 | Tối ưu lịch | Xét các tổ hợp lớp mới trong 28 ngày, tính tiền sau phí và đi lại, giải thích lớp bị loại |

Ba trang mới nằm trong Dashboard trên máy tính. Ứng dụng iPhone vẫn có các quyền G15.17 đã cấp, không được đọc thêm tọa độ và kết quả riêng tư. Bot không tự gửi tin đăng ký. Tính phương án chỉ tạo đề xuất, không ghi đè lịch dạy hoặc tạo giao dịch tài chính.

## P01 · Dừng và sao lưu

1. Tải BOT-ZALO-G1518-G1520.zip về Downloads. Giữ nguyên tên và kiểm tra Windows có tự thêm (1) không. Chỉ dùng một phương thức cập nhật. Tệp PATCH rời dành cho người tự áp dụng trên G15.17.
2. Nếu đang mở Dashboard, dừng theo dõi và bấm **Sao lưu ngay**. Giữ tệp .zatbak và khóa khôi phục riêng. Lưu bản sao mã nguồn nếu có chỉnh sửa cá nhân.
3. Dừng từng cửa sổ chạy tay bằng Ctrl+C và đợi đóng xong. Trình chạy nền có lệnh dừng bên dưới. Dừng riêng cửa sổ Tailscale Serve của AutoTutor nếu có.
4. Mở Docker Desktop. Dùng đúng tài khoản Windows đã tạo hồ sơ. Mở Windows PowerShell.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g1512.ps1 -Action Stop
if ($LASTEXITCODE -ne 0) { throw 'Check the background launcher' }
git status --short
node -v
docker info --format '{{.OSType}}'
docker compose version
Test-Path .\tests\g1517-directory.test.mjs
Test-Path .\apps\api\src\bot\quick.ts
~~~

Dùng Node 22.x từ 22.13, Git và Docker ở chế độ Linux containers. Hai dòng cuối phải là True. Tệp M và ?? từ các lần nâng cấp trước vẫn có thể còn. Không dùng git clean, reset --hard, xóa volume Docker hoặc xóa hồ sơ để giải quyết lỗi cập nhật.

Nếu chưa sao lưu đủ từng chế độ đã sử dụng, chạy đoạn sau tại thư mục dự án.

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

**Đạt** khi các hồ sơ đã dùng có bản sao được xác minh. Nếu dòng sao lưu không xuất hiện dù trước đây đã có hồ sơ, kiểm tra lại tài khoản Windows. G15.20 thêm bảng bot_planner. Trình khởi động G15.8 sẽ sao lưu tự động trước khi áp dụng thay đổi cơ sở dữ liệu cho từng hồ sơ cũ. Sau khi nâng cấp dữ liệu, việc đảo riêng mã nguồn có thể làm chương trình cũ từ chối mở dữ liệu mới.

## P02 · Giải nén và kiểm tra

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
$zip = Join-Path $HOME 'Downloads\BOT-ZALO-G1518-G1520.zip'
if (-not (Test-Path -LiteralPath $zip -PathType Leaf)) { throw 'ZIP not found in Downloads' }
$out = Join-Path $env:TEMP ('BOT-ZALO-G1518-G1520-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $out -ErrorAction Stop
$update = Join-Path $out 'Update-G1518-G1520.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD" -CheckOnly
if ($LASTEXITCODE -ne 0) { throw 'Preflight failed' }
~~~

**Đạt** khi có G15.18-G15.20 CHECK OK hoặc ALREADY INSTALLED. Bước này chỉ kiểm tra tệp, khóa hồ sơ và tính tương thích của bản vá. Giữ nguyên cửa sổ cho P03.

## P03 · Áp dụng bản vá và chạy kiểm thử

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File $update -Project "$PWD"
if ($LASTEXITCODE -ne 0) { throw 'Read the first error in the log' }
~~~

Chờ tới cuối quá trình. Bản nâng cấp không thêm gói npm mới. Trình chạy có thể cần Internet nếu thiếu phụ thuộc cũ. Bộ kiểm thử dùng dữ liệu Demo cách ly, không yêu cầu quét QR, không gửi tin Zalo hay gọi dịch vụ bản đồ thật.

**Đạt** khi có UPDATE OK hoặc ALREADY INSTALLED, số fail bằng 0 và các dòng cuối như sau.

~~~text
G15.18 + G15.19 + G15.20 OUTCOMES, TRAVEL, OPTIMIZATION, RLS AND RESTART PASS
G15.18 + G15.19 + G15.20 TEST PASS (isolated Demo)
G15.18-G15.20 UPDATE AND TESTS PASS
~~~

Nếu đã có UPDATE OK nhưng Docker chưa chạy, mở Docker Desktop, đợi docker info trả về linux, rồi chỉ chạy lại phần kiểm thử. Khi chạy riêng, dòng cuối là TEST PASS (isolated Demo).

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -TestOnly -SkipInstall
~~~

Để chạy riêng 42 bài kiểm thử mới sau khi cài, không cần Docker.

~~~powershell
node --experimental-strip-types --test .\tests\g1518-outcomes.test.mjs .\tests\g1519-road.test.mjs .\tests\g1520-optimizer.test.mjs
~~~

## P04 · Khởi động Demo

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -Demo -SkipInstall
~~~

1. Đợi **G15.20 DEMO READY**. Giữ cửa sổ PowerShell mở. Vào [Dashboard PC](http://127.0.0.1:3088) hoặc địa chỉ Web chương trình in ra.
2. Đăng nhập owner@autotutor.local bằng mật khẩu Dashboard Demo. Nếu đã có hồ sơ mà chương trình bất ngờ yêu cầu tạo mới, kiểm tra đúng người dùng và chế độ trước khi tiếp tục.
3. Kiểm tra ba mục mới ở thanh bên. Nhấn Ctrl+F5 nếu giao diện cũ còn trong bộ nhớ trình duyệt.
4. Ghi lại cấu hình cũ của Demo. Để so sánh số liệu, dùng bộ lọc cơ bản môn Toan, lớp 11, SV nam, kinh nghiệm 2 năm, ONLINE, ít nhất 250.000 đồng/buổi. Bật Worker và Bot. Không chặn nhóm thử, không giới hạn người gửi, tạm tắt bộ lọc nâng cao trong Demo. Giữ trống thứ Ba đến thứ Sáu 19h30–21h trong 4 tuần tới. Nhả các chỗ giữ thử cũ nếu cần.
5. Vào **Kết nối nguồn tin → Mở danh sách mẫu**. Chọn một nhóm Demo rồi **Bắt đầu theo dõi**. Không dùng dữ liệu PERSONAL để thử các bước mẫu.

## P05 · Xem ví dụ dự đoán

1. Mở **Cơ hội nhận lớp**. Khi hồ sơ chưa bật học, các lớp không có dự đoán cá nhân.
2. Trong Demo, mở **Thử dự đoán với 10 hồ sơ giả lập**. Ví dụ Toán 11 online có 7 lần nhận thành công trên 10 hồ sơ tương tự. Mô hình cho khoảng 66% sau khi tính trọng số và làm trơn. Khoảng tham khảo của tỷ lệ trong mẫu là 39–90%.
3. Bấm **Bật dự đoán** nếu muốn dùng kết quả đăng ký của hồ sơ Demo. Kiểm tra số mẫu. Ví dụ ở bước 2 không tăng số mẫu của bạn.

**Đạt** khi chương trình không tự suy ra kết quả từ hành động thích, bỏ qua, hết hạn hoặc hủy giữ chỗ. Mẫu ít có thể chưa hiện phần trăm. Dự đoán chỉ hỗ trợ quyết định và không cam kết trung tâm giao lớp.

## P06 · Tạo ba lớp thử và tính thu nhập

1. Vào **Tối ưu lịch → Thêm 3 lớp Demo** và xác nhận. Các lớp mẫu được phân tích và ghi vào lịch sử Demo, không phát tin lên Zalo. Với nhiều lớp cũ, bấm **Bỏ chọn hết**, chỉ chọn ba mã dưới đây.
2. Chọn **Thực nhận cao nhất**, tối đa 3 lớp mới, giới hạn 15 giờ mới mỗi tuần. Bấm **Tính phương án**.
3. Đối chiếu lịch tuần và khoản thực nhận trong 28 ngày.

| Mã | Thời gian mỗi tuần | Mức mỗi buổi | Kết quả khi không vướng lịch khác |
| --- | --- | ---: | --- |
| PL201 | T3 và T5, 19h30–21h | 380.000 đ | Bỏ vì trùng PL202 |
| PL202 | T3 và T5, 19h30–21h | 420.000 đ | Chọn, 3.360.000 đ |
| PL203 | T4 và T6, 19h30–21h | 320.000 đ | Chọn, 2.560.000 đ |

**Đạt** khi tổng là **5.920.000 đồng, 16 buổi, 6 giờ mỗi tuần**. Tra phần **Vì sao chưa chọn**. Ba lớp online đều có phí 0%. Tính lịch chưa tạo hồ sơ và chưa giữ chỗ.

Danh sách lấy từ 80 kết quả MATCHED gần nhất. Nếu không thấy mã, mở Lịch sử Bot xem có bị loại, đã tạo hồ sơ, đã chặn nguồn hoặc trùng dữ liệu cũ hay không. Mã đã thử trước đó có thể không được thêm lại. Một lớp đã có hồ sơ, kể cả hồ sơ hủy, không được đề xuất để đăng ký trùng.

## P07 · Đổi mục tiêu và giới hạn

| Thay đổi so với P06 | Kết quả dự kiến |
| --- | --- |
| Tối đa 1 lớp | Chọn PL202, 3.360.000 đồng |
| Tối đa 3 lớp, 2 giờ mỗi tuần | Không có lớp vừa giới hạn |
| 15 giờ, ít giờ nhất để đạt 3.000.000 đồng | PL202, 3 giờ mỗi tuần |
| Ít giờ nhất để đạt 6.000.000 đồng | Báo chưa đạt và hiện phương án tốt nhất 5.920.000 đồng |
| Thực nhận kỳ vọng theo AI, chưa đủ dữ liệu | Lớp chưa có ước tính bị loại riêng, không tự gán tỷ lệ |

Nhấn **Tính phương án** sau mỗi thay đổi. Hệ thống xét tối đa 12 lớp cùng lúc, tương ứng tối đa 4.096 tổ hợp tính cả tập rỗng. Lịch gốc, giờ bận, giữ chỗ, dạy bù, khoảng nghỉ, di chuyển và các lớp cùng tin được kiểm tra. Các buổi đã nhận không nằm trong giới hạn giờ lớp mới. Lịch đề xuất dùng khung giờ đã được bộ lọc chấp nhận, không tự đổi giờ lớp cũ hoặc thương lượng với trung tâm.

## P08 · Ghi nhận kết quả và kiểm tra AI

1. Trở về phương án P06. Bấm **Đăng ký nhanh** tại lớp PL202. Kiểm tra nháp và giờ.
2. Chỉ trong Demo, giả lập thao tác đã gửi bằng **Đã gửi trên Zalo · giữ lịch**. Kiểm tra có đúng một hồ sơ. Có thể hủy chỗ Demo qua **Hồ sơ nhận lớp → Hủy hồ sơ và nhả lịch**.
3. Trong **Cơ hội nhận lớp → Ghi kết quả đã biết**, tìm hồ sơ đó. Khi đã bật học, chọn **Đã nhận lớp** hoặc **Không nhận được** và xác nhận.
4. Kiểm tra bộ đếm tăng một. Sửa kết quả phải thay nhãn cũ. **Bỏ đánh dấu** phải trả số mẫu về trước đó. **Tạm dừng dự đoán** giữ nhãn để dùng lại. **Xóa nhãn đã ghi** yêu cầu xác nhận, tắt học và chỉ xóa nhãn thủ công.
5. Hồ sơ đã được giao hoặc đã ghi nhận trả phí trong quy trình quản lý có thể được nhận diện thành công khi bật học. Nhãn trong trang dự đoán không làm thay đổi trạng thái hồ sơ, học sinh, lịch hay tài chính.

Cần tối thiểu 8 kết quả hợp lệ khác với lớp đang xét và ít nhất 5 lớp tương tự cùng môn, cùng hình thức. Mô hình dùng tối đa 24 hàng xóm gần nhất theo khối, mức dạy, phí, ngày, thời gian, thời lượng và trung tâm. Dữ liệu chỉ gồm các lớp bạn đã đăng ký nên có thể thiên lệch. Khoảng tham khảo dùng tỷ lệ quan sát chưa tính trọng số, không phải độ chính xác đã được kiểm định trên người dùng thật.

## P09 · Thử bản đồ và tra tuyến

1. Vào **Bản đồ di chuyển**. Nền mặc định là lưới tọa độ cục bộ. **Bật nền đường** chỉ khi bạn đồng ý tải các ô đang xem từ OpenStreetMap. Có thể bỏ qua và dùng các tọa độ bên dưới. Nút cộng, trừ và mũi tên điều khiển vùng xem. Bấm trên bản đồ để điền tọa độ.
2. Lưu hai mốc thử. Dùng dấu chấm làm dấu thập phân nếu trình duyệt yêu cầu.

| Loại | Tên | Vĩ độ | Kinh độ |
| --- | --- | ---: | ---: |
| Điểm xuất phát | Mặc định | 10.780 | 106.695 |
| Khu vực dạy | Quận 1 | 10.773 | 106.698 |

3. Chọn **Đi từ → Điểm xuất phát**, **Đi đến → Quận 1**. Bấm **Tra đường ô tô** và chỉ xác nhận nếu đồng ý gửi hai tọa độ gần đúng tới dịch vụ định tuyến. Đường vừa tra có nét xanh liền. Nét đứt sau khi lưu chỉ nối hai ghim.
4. Hai tọa độ này từng trả về khoảng 1,6 km và 3 phút trong lần thử. Kết quả nhà cung cấp có thể thay đổi. Kiểm tra có đường và số dương, không yêu cầu khớp từng mét. Có thể **Đảo chiều** và tra lại.
5. Nếu không muốn tra ngoài, bỏ qua bước 3–4 và nhập số đo ở P10. Không cần API key. Hạn chế tra lặp lại liên tục.

**Quyền riêng tư** · Tọa độ lưu trong hồ sơ cục bộ được làm tròn ba chữ số thập phân. Hãy chọn giao lộ hoặc địa điểm công cộng gần nơi dạy. Không nhập tên học sinh, địa chỉ nhà hay số liên hệ. Khi bật nền, OpenStreetMap có thể biết IP và vùng bản đồ. Khi tra tuyến, máy chủ định tuyến nhận hai tọa độ và có lưu nhật ký. Ứng dụng không gửi kèm tên ghim, bài đăng, phiên Zalo hay thông tin hồ sơ. Nền ngoài tắt lại khi rời trang. Dữ liệu nền © OpenStreetMap contributors. Xem [quy định nền bản đồ](https://operations.osmfoundation.org/policies/tiles/), [dịch vụ định tuyến FOSSGIS](https://routing.openstreetmap.de/about.html) và [OSRM Route API](https://project-osrm.org/docs/v5.24.0/api/).

## P10 · Ghi thời gian đi thật hoặc hiệu chỉnh theo xe máy

1. Chọn chiều đi từ điểm xuất phát đến Quận 1. Nhập 5.4 km, thời gian 20 phút, dự phòng 5 phút. Đánh dấu **Dùng cho cả hai chiều** và **Lưu chặng**. Đây là bộ số liệu thử riêng để tính tay, khác với kết quả đường ô tô P09.
2. Mở **Các chặng đã lưu**. Cả hai chiều phải hiện 25 phút.
3. Tại đúng chiều đi, nhập **Thời gian đã đi** là 26 rồi bấm **Ghi lần đi**. Chiều đi phải đổi thành 31 phút, chiều về vẫn là 25. Các lần đo sau lấy trung vị của tối đa 7 lần gần nhất theo từng chiều. Với số mẫu chẵn, hệ thống dùng số giữa lớn hơn, rồi cộng dự phòng.
4. Khi dùng thật, có thể bỏ chọn dùng cả hai chiều và lưu riêng từng chiều. Thời gian đi thực tế do bạn tự đo. Bot không theo dõi GPS nền và không nhận dữ liệu kẹt xe trực tiếp.
5. Nếu cập nhật tọa độ ghim, các chặng liên quan bị xóa để tránh dùng tuyến cũ. Ghi đè một chặng thay thế dữ liệu đo của chặng đó. Giới hạn 41 ghim gồm điểm xuất phát, 120 chặng có hướng, 300 km và 360 phút mỗi chiều.

**Đạt** khi số phút hai chiều được lưu độc lập. Khi hai lớp liên tiếp ở khu vực khác nhau, bộ tối ưu ưu tiên chặng đã khai báo đúng hướng, sau đó tra cấu hình Hồ sơ nâng cao. Nếu chưa có tuyến trực tiếp, hệ thống có thể dự trù đi qua điểm xuất phát.

## P11 · Đồng bộ vào hồ sơ và kiểm tra lớp trực tiếp

1. Chỉ trong Demo, ghi lại cấu hình cũ trước khi dùng **Hồ sơ nâng cao → Dùng mẫu 2 hồ sơ → Lưu bộ lọc nâng cao**. Kiểm tra đã bật hồ sơ và cho phép dạy trực tiếp. Mẫu thay cấu hình nâng cao của Demo.
2. Trở lại **Bản đồ di chuyển → Dùng trong bộ lọc lớp mới**. Tại Quận 1, bấm **Đồng bộ khu vực** và xác nhận. Kiểm tra Hồ sơ nâng cao đã có Quận 1, 5,4 km và 31 phút. Bộ lọc cũ dùng một giá trị chung nên lấy quãng đường và số phút lớn hơn trong hai chiều. Bộ tối ưu vẫn dùng riêng 31 và 25 phút. Cần đồng bộ lại sau khi thay đổi số liệu nếu muốn cập nhật bộ lọc.
3. Để thử ghi một lớp trực tiếp, vào **Đọc ảnh**. Dùng ảnh mẫu trong dự án ở tests\fixtures\g1515\lop-mau.png. Sau khi nhận dạng, thay chữ trong ô kiểm tra bằng nội dung giả lập sau. Chỉ dùng thao tác thay nội dung này trong Demo.

~~~text
GS20199. Toán 11
Trực tiếp
ĐC: Quận 1
Yêu cầu: SV nam 2 năm kinh nghiệm
Lịch: T3,5 19h30-21h
HP: 450k/b
Phí 0%
~~~

4. Chọn đúng nhóm cho phép. Bấm **Phân tích chữ đã kiểm tra** rồi **Xác nhận lưu vào lịch sử**. Kiểm tra đã nhả chỗ PL202 ở P08. Nếu mã này đã dùng trước đó, dùng mã Demo mới.
5. Trong **Tối ưu lịch**, chọn riêng lớp mới, tối đa 2 lớp, 12 giờ mỗi tuần, chi phí 2.000 đồng/km và **Thực nhận cao nhất**. Bấm **Tính phương án**.

| Khoản | Phép đối chiếu |
| --- | ---: |
| Tổng số buổi | 2 × 4 = 8 |
| Học phí | 8 × 450.000 = 3.600.000 đ |
| Chi phí di chuyển | 8 × 10,8 × 2.000 = 172.800 đ |
| Phí nhận lớp | 0 đ |
| Thực nhận dự kiến | **3.427.200 đ** |
| Tổng thời gian mới mỗi tuần | 2 × (90 + 31 + 25) = **292 phút** |

Công thức dùng buổi học xác định theo lịch 28 ngày kể từ ngày mai. Với đơn giá giờ, tính theo số phút từng buổi. Phí phần trăm được dự trù trên tổng học phí 28 ngày. Thời gian và chi phí đi lại dự trù khứ hồi riêng cho mỗi buổi, chưa cộng phần có thể tiết kiệm do nối hai lớp trên cùng hành trình. Đối chiếu điều khoản thật của trung tâm trước khi nhận. Lớp không rõ mã, thiếu phí, chỉ báo giá theo tháng, chưa rõ lịch hoặc thiếu tuyến cần xem lại. Các ngưỡng cứng của hồ sơ, chặn nguồn và lịch bận vẫn có hiệu lực.

## P12 · Kiểm tra lưu trữ, xung đột và dừng khẩn cấp

1. Ghi số sao nguồn cũ, số mẫu đã xác nhận, các ghim và số phút hai chiều. Dừng Demo bằng Ctrl+C, đợi đóng xong rồi chạy lại P04. Kiểm tra dữ liệu còn nguyên.
2. Thử mở một bản nháp từ lớp phù hợp. Trên một cửa sổ Dashboard khác đăng nhập cùng hồ sơ, thay đổi một lần đo. Khi xác nhận trên nháp cũ trong Demo, ứng dụng phải yêu cầu kiểm tra lại. Tải lại và tính phương án mới.
3. Tắt Bot hoặc dừng Worker trong Demo. Việc tính phương án cần Bot và Worker đang hoạt động. Không được tạo giữ chỗ mới từ nguồn đang dừng. Bật lại sau khi thử.
4. Khôi phục cấu hình Demo nếu cần. Kiểm tra lịch gốc không bị tự động thay đổi. Danh sách đang đánh dấu và kết quả tối ưu là bản xem trước, cần tính lại khi mở trang.

## P13 · Mở hồ sơ cá nhân

Dừng Demo trước. Nếu thường dùng trình chạy nền, mở lại đúng lối tắt cũ sau khi đã hoàn thành P03. Nếu chạy tay, dùng lệnh sau. Bỏ -PhonePush nếu không dùng iPhone.

~~~powershell
Set-Location D:\Projects\zalo-auto-tutor-platform
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g158-local.ps1 -PersonalQR -RememberSession -PhonePush -SkipInstall
~~~

Chờ G15.20 PERSONAL QR READY. Đăng nhập Dashboard PERSONAL đúng tài khoản và kiểm tra lịch sử, nhóm, Worker, bộ lọc. Chọn **Dùng phiên đã lưu** trong Kết nối nguồn tin nếu còn hiệu lực. Chỉ theo dõi nhóm được phép. Chế độ QR cá nhân dùng SDK không chính thức nên có thể gặp giới hạn tài khoản hoặc thay đổi kết nối.

Bật dự đoán khi muốn học từ dữ liệu cá nhân. Dùng vị trí gần đúng và số đo riêng. Đọc kỹ dự kiến thu nhập và điều kiện lớp trước khi gửi. Chỉ tự xác nhận đã gửi khi thực sự đã gửi trên Zalo. Không cần OA, token mới hoặc ghép lại điện thoại nếu phiên cũ vẫn sử dụng được.

## Xử lý nhanh

| Dấu hiệu | Cách kiểm tra |
| --- | --- |
| ZIP not found | Xem tên tệp trong Downloads và thay biến $zip bằng đường dẫn chính xác nếu cần. |
| Preflight failed hoặc prerequisite missing | Kiểm tra đúng dự án G15.17, đọc tệp có xung đột, giữ nguyên chỉnh sửa riêng. |
| DB_PORT_IN_USE_OR_RESERVED | Dừng bản chạy song song và kiểm tra cổng đặt riêng. Giữ nguyên volume dữ liệu. |
| Không thấy phần trăm | Kiểm tra bật học, số kết quả đã xác nhận và số lớp tương tự. |
| Mất nền bản đồ hoặc tra không được | Vẫn có thể nhập thời gian và quãng đường đã đo. Thử lại sau, tránh tra nhiều lần liên tiếp. |
| Không thấy lớp trực tiếp | Kiểm tra tên vùng, cả hai chiều, hồ sơ OFFLINE, giới hạn km, số tiền thực nhận và khoảng nghỉ. Bộ lọc cơ bản để lớp trực tiếp ở trạng thái cần xem lại. |
| Đổi bộ lọc rồi lớp cũ không xếp được | Bộ lọc mới có thể khiến quyết định cũ hết hiệu lực. Đối chiếu tin còn tuyển, tránh đăng ký từ kết quả cũ hoặc tạo mã giả trong PERSONAL. |
| Cần khôi phục dữ liệu | Dừng ứng dụng, giữ nguyên mã và hồ sơ hiện có. Kiểm tra đúng bản sao .zatbak theo chế độ trước khi dùng chức năng khôi phục G15.8. Không chia sẻ mật khẩu, QR, cookie, mã ghép hay tệp chứa thông tin riêng. |

**Phạm vi kiểm chứng** · Đã kiểm tra bản vá từ G15.17, build TypeScript, PostgreSQL 16 thật, bản sao tự động trước nâng cấp, quyền dữ liệu theo chủ sở hữu, trình duyệt Chromium và truy vấn tuyến OSRM bằng hai mốc công cộng. Nền bản đồ được thử với dữ liệu giả lập. Môi trường phát triển dùng Linux và PowerShell 7. Windows DPAPI, Docker Desktop, phiên Zalo cá nhân, nền đường thực tế trên mạng của bạn và iPhone cần kiểm tra trên thiết bị của bạn.
