# G1.11–G1.12 — Feasibility: Zalo, Store, pháp lý
Ngày tra cứu 09/12/2026. Kết quả thiết kế, không phải xác nhận được cấp quyền hoặc store approval.

## Zalo: go/no-go theo capability
| Capability | Decision | Điều kiện / giới hạn |
|---|---|---|
| local_manual_input | GO_LOCAL | Chỉ nội dung người dùng có quyền cung cấp; lọc dữ liệu cá nhân |
| local_draft_copy | GO_LOCAL | Người dùng chủ động gửi bên Zalo; không đọc clipboard nền |
| mock_worker | GO_LOCAL | Dữ liệu giả, delivered=false |
| oa_gmf_receive | CONDITIONAL | OA và nhóm do OA quản lý; cần đúng scope, consent, webhook proof |
| oa_reply | CONDITIONAL | Đúng OA, tương tác/loại tin và hạn mức; cần app approval |
| personal_group_read | NO_GO_LIVE | Không có bằng chứng API chính thức cho nhóm cá nhân bên thứ ba |
| personal_dm_auto | NO_GO_LIVE | Chưa xác minh quyền tự động nhắn riêng từ tài khoản cá nhân |
| personal_reaction | NO_GO_LIVE | Chưa xác minh quyền tự động thả tim |
| personal_attachment | NO_GO_LIVE | Chưa xác minh quyền gửi CV/tệp tự động |
| personal_session_import | NO_GO_LIVE | Không nhập cookie/session cũ |
| oa_attachment | CONDITIONAL | Cần kiểm tra loại tệp, permission và consent theo endpoint |

Tài liệu chính thức mô tả OA OpenAPI, nhóm GMF do OA doanh nghiệp tạo/quản lý và quyền app được cấp. Không suy ra quyền đọc nhóm cá nhân khác chỉ từ tư cách thành viên. Legacy library hoạt động kỹ thuật không chứng minh quyền thương mại. Không dùng cookie/OTP thu thập, giả lập né hạn chế, scraping trái phép hoặc bypass bảo vệ. Mọi liveEnabled=false trong contract hiện tại. Nếu không có phê duyệt cụ thể, sản phẩm vẫn chạy với nhập tin được phép, draft copy, class/calendar/finance và org quản lý thủ công.

Evidence gate G10: owner/provider app ID; tài liệu endpoint đúng chức năng và account type; scope approval; quyền đối với source và recipient; giới hạn, retention, consent; test tài khoản thử được cấp phép; review pháp lý; audit và rollback/stop; expiry/recheck khi policy đổi. Chỉ bật capability đã duyệt, không mở toàn cục. Không gửi thật trong G1. Không cam kết tốc độ/số nhóm hoặc khả năng chạy 24/7 của provider.

## Apple & Google
| Hạng mục | Hướng thiết kế | Gate |
|---|---|---|
| Apple 3.1.1/3.1.2 | thuê bao số trong app ưu tiên StoreKit/IAP; ngoại lệ theo storefront phải kiểm chứng riêng | G14/G15 |
| Google Payments | Play Billing cho feature số trừ ngoại lệ áp dụng | G14/G15 |
| Account deletion | iOS trong app; Google trong app + web link hoạt động | G3/G15 |
| Privacy/Data safety | khai báo dữ liệu/SDK thật, retention, privacy URL, support URL | G15 |
| Login | email/password trước; nếu thêm social login đánh giá 4.8 Apple | G3/G15 |
| Review | demo account, sandbox purchase/restore, mô tả rõ tính năng bị khóa | G15 |
| Brand | tên Zalo Auto Tutor chỉ là tên làm việc; kiểm tra trademark/không mạo danh | trước public |
| App build | iOS signing/macOS/Xcode, Android signing, test device | G8/G15 |

Không đưa payment website vào app để né chính sách. Chưa chọn pricing, merchant, storefront, developer account; cần kiểm chứng lại quy định tại thời điểm release. Entitlement đọc từ backend; receipt verification, refund/cancel/expiry; free data không khóa. Không có store submission trong G1.

## Nguồn công khai đã tra cứu
- Z1 Zalo For Developers: https://developers.zalo.me/docs
- Z2 Zalo OA quản lý nhóm GMF: https://oa.zalo.me/home/documents/guides/quan-ly-nhom-gmf_1954166378348758227
- Z3 OA khởi tạo app và cấp quyền: https://oa.zalo.me/home/documents/guides/Khoi-tao-ung-dung-va-cap-quyen_117071366476220195
- Z4 OA loại tin nhắn: https://oa.zalo.me/home/documents/guides/tong-quan-cac-loai-tin-nhan-tren-zalo-official-account-_3651713298729094511
- Z5 Điều khoản Zalo: https://zalo.me/dieukhoan/
- A1 Apple Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- A2 Apple account deletion: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/
- G1 Google Payments: https://support.google.com/googleplay/android-developer/answer/9858738?hl=en
- G2 Google account deletion: https://support.google.com/googleplay/android-developer/answer/13327111?hl=en
- G3 Google User Data: https://support.google.com/googleplay/android-developer/answer/10144311
- L1 Luật 91/2025/QH15: https://chinhphu.vn/?classid=1&docid=214590&pageid=27160&typegroupid=3
- L2 NĐ 356/2025/NĐ-CP: https://chinhphu.vn/?classid=1&docid=216387&pageid=27160&typegroupid=3
- L3 Chính phủ: dữ liệu trẻ em https://xaydungchinhsach.chinhphu.vn/quy-dinh-bao-ve-du-lieu-ca-nhan-cua-tre-em-nguoi-bi-mat-hoac-han-che-nang-luc-hanh-vi-dan-su-119250725165056743.htm

Đã tra cứu trang tài liệu/chính sách công khai, không đọc toàn văn PDF pháp lý trong G1. Không thay thế thẩm định pháp lý. Bằng chứng approval thực tế chưa có; do đó live NO-GO/CONDITIONAL.
