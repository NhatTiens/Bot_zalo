# G1.3 — PRD, phạm vi và release gates

Mục tiêu: một nền tảng mới quản lý công việc dạy học, không phải marketplace. Dữ liệu lớp/lịch/lương miễn phí và không phụ thuộc tích hợp. Hai bot độc lập về nghiệp vụ; một app Android/iOS; admin riêng. Không chat nội bộ, không giữ/thu hộ phí nhận lớp, không đảm bảo giao dịch.

| Release | Phạm vi bắt buộc | Không thuộc release | Gate |
|---|---|---|---|
| A — internal core | G2–G7: account, classes, calendar, finance, export/import | bot live, thanh toán | phân quyền, ledger và dữ liệu đúng |
| B — tutor MVP | G8–G11: mobile, nhập tin được phép, parser, simulator, draft thủ công, xác nhận lớp, CV, push | live automation khi chưa được phép | E2E tutor, mobile thật, privacy |
| C — org pilot | G12–G13: org, applicant, assignment, reply mock, admin | auto-reply live chưa được phép | tenant, state, audit, hỗ trợ |
| D — commercial | G14–G16: entitlement/billing, QA, store | mọi capability chưa được cấp | policy/legal, store, load, recovery |

P0: dữ liệu, auth, calendar, finance, review, quyền và stop; P1: CV, org, thông báo, billing theo release; P2: AI, analytics nâng cao, lịch ngoài, tối ưu chi phí. G1 ưu tiên các đường đi dọc thay vì xây hết các bảng trước khi có use case.

KPI pilot đề xuất: tỉ lệ hoàn thành thêm lớp/ghi thu ≥90% trong test người dùng được mời; tỷ lệ parse đúng các trường quan trọng ≥95% trên tập holdout có nhãn; 0 hành động sai người/khác tenant trong tập nghiệm thu; tỷ lệ lỗi API <1% ở tải mục tiêu; chi phí trên workspace hoạt động đo trước chốt giá. Các ngưỡng không phải kết quả đo. Giá, tên thương mại, số nhóm, quota, điều khoản, trial chưa phê duyệt. Không thu phí cho chức năng không khả dụng.
