# G1.7 — API contract
`openapi.json` là OpenAPI 3.1 design contract, không phải endpoint đã chạy. URL .invalid cố ý không gọi mạng. Các đường dẫn tương đối `/api/v1`; health production có thể expose ở root qua reverse proxy. G0 dev smoke giữ `/health/live` và `/api/v1/meta` riêng.

- Bearer access JWT ngắn hạn; refresh opaque, hash khi lưu, rotation family; mobile secure storage. Admin MFA + reauth. Public auth rate limit và lỗi không tiết lộ tài khoản có tồn tại. `X-Workspace-Id` chỉ là selector; backend xác minh membership và role; worker scope riêng. Không nhận tenant trong payload. Cross-tenant 404; thiếu quyền trong scope 403.
- `If-Match: "<version>"` cho mutation sửa trạng thái/record; stale 412; `Idempotency-Key` cho create/action/ledger; cùng key + hash trả lại kết quả, khác hash 409; concurrent request lock key. 24h TTL thông thường đề xuất, nhưng nghiệp vụ tài chính/assignment/provider event có unique bền vững.
- 400 malformed, 422 sai business schema, 409 conflict, 429 rate limit, 503 not ready; error `{code,message,requestId}`. JSON max size theo route; pagination cursor opaque gắn scope/filter, limit 1–100. UTC instant + local dates. Không có endpoint gửi Zalo thật, cookie hoặc OTP Zalo.
- Confirm application phải có offer đã ghi và explicit confirmation; server không tin giá/lịch từ request nếu không validate. `slots` dùng ISO day; tạo class atomic, trả cùng class nếu replay hợp lệ. `ClassInput` dùng price policy; gói/giờ cần thêm tham số policy ở G6 trước khi hỗ trợ, không chấp nhận giá trị thiếu.
- Upload URL chỉ cho object quarantine đã định danh; completion kiểm tra checksum/dung lượng thực và scan. Download endpoint phải qua authenticated recipient binding, stream hoặc signed URL rất ngắn, kiểm tra revoke trước cấp. G1 chưa chốt provider và implementation download. Import chỉ dùng object được cấp quyền, không đọc đường dẫn server. Webhook Apple/Google phải xác minh chữ ký/provider identity và receipt với server; `ProviderEvent` là envelope logic minh họa (Google Pub/Sub adapter sẽ cần mapping thực tại G14), không coi client JSON là giao dịch thật.
- API baseline tập trung use case P0 và hành trình chính. Các endpoint chi tiết như password reset session list, profile filters, class status action, recurring busy, invoice generation/adjustments, payment allocations, import upload, job polling, secure download, template/coupon CRUD, ticket, role update, plan catalog và analytics sẽ được đặc tả bổ sung tại phase triển khai trước code; không coi các chức năng đó đã có contract đầy đủ. Schema phải version theo ADR nếu thay đổi.

| Operation | Method / Path | Phase | Requirement |
|---|---|---|---|
| register | POST `/auth/register` | G3 | FR-001 |
| login | POST `/auth/login` | G3 | FR-001 |
| verify | POST `/auth/verify` | G3 | FR-001 |
| refresh | POST `/auth/refresh` | G3 | FR-001 |
| forgot | POST `/auth/forgot` | G3 | FR-001 |
| reset | POST `/auth/reset` | G3 | FR-001 |
| logout | POST `/auth/logout` | G3 | FR-001 |
| listWorkspaces | GET `/workspaces` | G3 | FR-002 |
| createOrganization | POST `/organizations` | G3 | FR-002 |
| inviteMember | POST `/memberships` | G3 | FR-002 |
| revokeMember | DELETE `/memberships/{id}` | G3 | FR-002 |
| getProfile | GET `/profile` | G4 | FR-003, FR-013 |
| updateProfile | PUT `/profile` | G4 | FR-003, FR-013 |
| listStudents | GET `/students` | G4 | FR-003 |
| createStudent | POST `/students` | G4 | FR-003 |
| getStudent | GET `/students/{id}` | G4 | FR-003 |
| updateStudent | PUT `/students/{id}` | G4 | FR-003 |
| archiveStudent | DELETE `/students/{id}` | G4 | FR-003 |
| listClasss | GET `/classes` | G4 | FR-003 |
| createClass | POST `/classes` | G4 | FR-003 |
| getClass | GET `/classes/{id}` | G4 | FR-003 |
| updateClass | PUT `/classes/{id}` | G4 | FR-003 |
| archiveClass | DELETE `/classes/{id}` | G4 | FR-003 |
| listRules | GET `/calendar/rules` | G5 | FR-005 |
| createRule | POST `/calendar/rules` | G5 | FR-005 |
| getRule | GET `/calendar/rules/{id}` | G5 | FR-005 |
| updateRule | PUT `/calendar/rules/{id}` | G5 | FR-005 |
| archiveRule | DELETE `/calendar/rules/{id}` | G5 | FR-005 |
| listBusys | GET `/calendar/busy` | G5 | FR-005, FR-006 |
| createBusy | POST `/calendar/busy` | G5 | FR-005, FR-006 |
| getBusy | GET `/calendar/busy/{id}` | G5 | FR-005, FR-006 |
| updateBusy | PUT `/calendar/busy/{id}` | G5 | FR-005, FR-006 |
| archiveBusy | DELETE `/calendar/busy/{id}` | G5 | FR-005, FR-006 |
| addRevision | POST `/classes/{id}/revisions` | G4 | FR-004 |
| listLessons | GET `/calendar/lessons` | G5 | FR-005 |
| checkCalendar | POST `/calendar/check` | G5 | FR-006 |
| setAttendance | PUT `/calendar/lessons/{id}/attendance` | G5 | FR-005, FR-007 |
| createMakeup | POST `/calendar/makeups` | G5 | FR-005, FR-007 |
| financeSummary | GET `/finance/summary` | G6 | FR-007, FR-009 |
| listPayments | GET `/finance/payments` | G6 | FR-008 |
| recordPayment | POST `/finance/payments` | G6 | FR-008 |
| recordRefund | POST `/finance/refunds` | G6 | FR-008 |
| previewImport | POST `/imports/preview` | G7 | FR-010 |
| commitImport | POST `/imports/{id}/commit` | G7 | FR-010 |
| exportWorkspace | POST `/exports` | G7 | FR-010 |
| ingestText | POST `/opportunities` | G9 | FR-012 |
| listOpportunities | GET `/opportunities` | G9 | FR-012, FR-014 |
| simulateMatch | POST `/opportunities/{id}/simulate` | G9 | FR-013, FR-014 |
| previewDraft | POST `/opportunities/{id}/draft` | G9 | FR-014 |
| createApplication | POST `/applications` | G9 | FR-015 |
| transitionApplication | POST `/applications/{id}/transition` | G9 | FR-015 |
| confirmApplication | POST `/applications/{id}/confirm` | G9 | FR-015, FR-006 |
| listBots | GET `/bots` | G10 | FR-016 |
| controlBot | POST `/bots/{id}/control` | G10 | FR-016 |
| listCapabilities | GET `/capabilities` | G10 | FR-017 |
| requestUpload | POST `/documents/uploads` | G11 | FR-018 |
| listDocuments | GET `/documents` | G11 | FR-018 |
| completeUpload | POST `/documents/{id}/complete` | G11 | FR-018 |
| shareDocument | POST `/documents/{id}/shares` | G11 | FR-018 |
| revokeShare | DELETE `/document-shares/{id}` | G11 | FR-018 |
| deleteDocument | DELETE `/documents/{id}` | G11 | FR-018 |
| listNotifications | GET `/notifications` | G8 | FR-011, FR-019 |
| readNotification | POST `/notifications/{id}/read` | G11 | FR-019 |
| registerDevice | POST `/devices` | G8 | FR-011, FR-019 |
| createRecruitment | POST `/recruitments` | G12 | FR-020 |
| listRecruitments | GET `/recruitments` | G12 | FR-020 |
| createApplicant | POST `/recruitments/{id}/applicants` | G12 | FR-020 |
| listApplicants | GET `/recruitments/{id}/applicants` | G12 | FR-020 |
| transitionRecruitment | POST `/recruitments/{id}/transition` | G12 | FR-020 |
| replyPreview | POST `/recruitments/{id}/reply-preview` | G12 | FR-021 |
| adminHealth | GET `/admin/health` | G13 | FR-022, NFR-003 |
| adminStop | POST `/admin/stop` | G13 | FR-022 |
| requestPrivacy | POST `/privacy/requests` | G3 | FR-025 |
| getEntitlements | GET `/entitlements` | G14 | FR-023 |
| verifyPurchase | POST `/billing/verify` | G14 | FR-023 |
| appleWebhook | POST `/billing/webhooks/apple` | G14 | FR-023 |
| googleWebhook | POST `/billing/webhooks/google` | G14 | FR-023 |
| liveHealth | GET `/health/live` | G2 | NFR-003 |
| readyHealth | GET `/health/ready` | G2 | NFR-003 |
