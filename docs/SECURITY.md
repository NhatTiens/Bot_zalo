# An toàn và dữ liệu
Không đưa Recovery_PRIVATE, .env, cookie, QR, token, VAPID private key, dữ liệu học sinh hoặc CV thật vào Git. .gitignore không thay thế secret scanning. Nếu bí mật đã lộ, thu hồi và thay khóa. Không tự động hóa Zalo khi chưa có quyền được kiểm chứng. Không vượt giới hạn hoặc cơ chế bảo vệ. Mặc định mock, không external action; server G0 chỉ bind loopback, không auth và không dành cho production.

Trước beta: đánh giá quyền riêng tư và pháp lý hiện hành, bảo vệ dữ liệu trẻ em, phân quyền tenant, audit tối thiểu, consent CV, retention/delete/export, backup mã hóa ngoài VPS, restore test. Không coi quyền thành viên nhóm là quyền tự động thu thập hoặc gửi hàng loạt.
