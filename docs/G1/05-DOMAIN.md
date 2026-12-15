# G1.5 — Domain model và invariants

| Context | Aggregate / owner | Invariants và transaction |
|---|---|---|
| Identity | User, Session, Workspace, Membership | identity global; resource scope từ membership server; revoke session ngay |
| Teaching | Student, TeachingClass, ClassRevision | lớp thuộc personal; revision không chồng; archive thay delete nếu có ledger |
| Calendar | ScheduleRule, Lesson, BusySlot, Reservation | cùng workspace lock lịch; mọi writer dùng cùng transaction; nửa mở [start,end) |
| Finance | Invoice, LedgerEntry, Allocation | append-only; reverse thay sửa; tổng phân bổ ≤ tiền khả dụng; refund tham chiếu receipt |
| Discovery | Source, Opportunity, ParseRevision, MatchResult | nguồn được phép; class code chỉ unique trong source phù hợp; lưu provenance |
| Application | Application, ApplicationEvent | offer không là confirmation; class creation idempotent; không gửi ngoài mặc định |
| Recruitment | Recruitment, Applicant, Assignment | một assignment hiệu lực/lớp; reopen tăng version; không chia sẻ personal tự động |
| Documents | Document, Share | quarantine → clean; owner consent; revoke token, không public bucket |
| Operations | BotInstance, Job, Outbox, Audit | desired/actual riêng; lease + fence; fail closed; timeout unknown |
| Billing | PlanVersion, Subscription, Entitlement, PurchaseEvent | store event id unique; giá snapshot; free management luôn được phép |

## Quy tắc lịch
- G5 mở rộng lịch lặp theo ngày hiệu lực; materialize horizon 90 ngày (đề xuất), ngoài horizon phải kiểm tra recurrence trực tiếp hoặc từ chối xác nhận, không coi là rảnh. Chỉ cho lịch một ngày ở MVP, qua đêm tách thành hai interval liên kết. DST phải có test nếu hỗ trợ timezone khác VN.
- ISO day 1–7; legacy 2–8 chuyển bằng `old-1` sau khi kiểm tra schema. `T2,4,7,CN` → [1,3,6,7]. `Sx` là tập ứng viên, không phải tất cả ngày bắt buộc. Cần số buổi và thời lượng; nếu thiếu -> review. 19:30, sáng 07–12, chiều 13:30–17 là cấu hình cá nhân; giờ rõ trong tin ưu tiên hơn default.
- Khoảng cách đúng 30 phút là hợp lệ khi gap=30; 29 phút là conflict. Giữ chỗ có expiry, chỉ reservation ACTIVE chưa hết hạn chặn. Lịch bận có thể chồng nếu người dùng xác nhận, nhưng bot không override. Lịch học bù lưu trong app; mặc định không đưa vào matching theo nghiệp vụ cá nhân cũ, người dùng có thể bật; phải cảnh báo nếu loại trừ.
- Xác nhận lớp: lock theo personal workspace; đọc lịch mới nhất, kiểm tra overlap/gap, tạo teaching class + schedule + application event + outbox trong một transaction. Không lock chỉ tại Redis. Lệnh cũ phải bị từ chối bằng version. Không tự sửa lịch đã dạy.

## Quy tắc tài chính
- `projected` = giá trị buổi dự kiến theo revision/policy + điều chỉnh đã xác nhận; `earned` = giá trị buổi đủ điều kiện đã thực hiện (hoặc theo chính sách v1 của lớp: đã đến ngày, hiển thị nhãn đúng); `due` = tổng nghĩa vụ đến hạn, không đồng nhất earned; `cash_net` = receipts − refunds trong kỳ thu; `outstanding_due` = max(0, due − net allocated tới nghĩa vụ đến hạn); `credit` = tiền chưa phân bổ, không âm hóa công nợ.
- Advance: kỳ có invoice đến hạn đầu tháng; earned vẫn tăng theo buổi đủ điều kiện. Earned billing: khoản đến hạn theo buổi hoặc kỳ đã chọn. Gói nhiều buổi/giờ có policy riêng, không suy đoán số tuần/tháng; nếu không có duration, không quy đổi giờ.
- Mỗi buổi có price snapshot và revision; sửa ngày hiệu lực chỉ ảnh hưởng buổi tương lai chưa chốt. Nghỉ có thể thu hoặc không; học bù thay thế cùng obligation key, không cộng hai lần; học thêm độc lập có key khác. Thay đổi sau kỳ chốt dùng adjustment, không rewrite lịch sử.
- Receipt/refund lưu amount dương, direction theo kind; refund không vượt phần còn có thể hoàn; phân bổ/reversal cùng transaction; integer VND dùng bigint DB, JSON integer giới hạn 9e15 hoặc contract decimal string (chọn integer giới hạn 9e15); cấm float.
- Ví dụ: invoice advance 2.000.000, 4/8 buổi đủ điều kiện 1.000.000, receipt 1.500.000 → due 2.000.000; earned 1.000.000; cash 1.500.000; outstanding 500.000. Refund 200.000 đã phân bổ → cash 1.300.000, outstanding 700.000 (nếu invoice không giảm). Nếu giảm invoice 200.000 thì outstanding 500.000. Đây là golden case chứ không phải số liệu thật.

## Event boundaries
`TeachingClassConfirmed`, `CalendarChanged`, `PaymentRecorded`, `RecruitmentReopened`, `SubscriptionChanged`, `DocumentRevoked`, `BotStopRequested` ghi outbox cùng transaction. Consumer at-least-once với idempotency; không hứa exactly-once external. Không đưa dữ liệu riêng tư vào payload queue ngoài ID và version cần thiết.
