# G1.8 — State machines
`state-machines.json` là transition matrix chuẩn thiết kế; guard phải thực thi server trong transaction. Các enum G0 là demo đơn giản, không thay thế state model G1. Không thay code domain G0 trong G1.

## Application (manual first)
```mermaid
stateDiagram-v2
 [*] --> DISCOVERED
 DISCOVERED --> REVIEW
 REVIEW --> DRAFT_READY
 DRAFT_READY --> SENT_MANUAL
 SENT_MANUAL --> OFFERED
 OFFERED --> CONFIRMED
```
DRAFT_READY chỉ tạo nội dung, không gửi; SENT_MANUAL do người dùng ghi nhận, không khẳng định provider delivery. OFFERED có bằng chứng/ghi chú người dùng; CONFIRMED chỉ sau explicit confirmation và kiểm tra lịch; class creation cùng transaction. Reject/cancel/expire hợp lệ trước confirmation theo matrix. Lớp đã xác nhận được quản lý riêng trong teaching; không xóa history khi dừng lớp.

## Recruitment
```mermaid
stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> OPEN
 OPEN --> REVIEWING
 REVIEWING --> OFFERED
 OFFERED --> FILLED
 OFFERED --> OPEN
 FILLED --> OPEN: reopen
```
Manager có quyền + ứng viên đã nhận + một active assignment mới chuyển FILLED. Reopen thu hồi assignment, version++, invalidates queued replies; không tự chuyển vì có tin đăng ký. Reply chỉ preview/mock ở baseline, intent phải là đăng ký đúng lớp và FILLED còn hiệu lực.

## Job & bot
QUEUED → RUNNING → SUCCEEDED / FAILED / UNKNOWN / CANCELLED. CANCELLED chỉ trước dispatch; UNKNOWN chỉ reconcile bằng kết quả xác thực, không retry tự động. Retry lỗi transient được chứng minh chưa dispatch là job attempt mới cùng action key và fence trong transaction, không tạo hành động mới. Tách desired state RUNNING/PAUSED/STOPPED khỏi actual state. Stop tăng stop_epoch, worker kiểm tra ngay trước side effect; job đang dispatch có thể không thu hồi được. Mock không được báo đã gửi thật.

## Documents & subscription
CV quarantine → clean/rejected → deleted; share active/expired/revoked được đánh giá theo thời điểm. Subscription CANCELLED là đã hủy gia hạn, có thể còn entitlement tới expires_at; EXPIRED/REFUNDED tính theo server verified store state, không dựa trên client. Trial/active/grace/cancelled không mặc nhiên cấp mọi capability. Free calendar/finance không phụ thuộc subscription. G14 cần chi tiết provider-specific state, proration và dispute.
