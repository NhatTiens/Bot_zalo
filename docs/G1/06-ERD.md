# G1.6 — Logical ERD & data dictionary

```mermaid
erDiagram
 USERS ||--o{ MEMBERSHIPS : joins
 WORKSPACES ||--o{ MEMBERSHIPS : grants
 WORKSPACES ||--o{ CLASSES : owns
 STUDENTS ||--o{ CLASSES : attends
 CLASSES ||--o{ CLASS_REVISIONS : versions
 CLASSES ||--o{ SCHEDULE_RULES : schedules
 CLASSES ||--o{ LESSONS : holds
 CLASSES ||--o{ INVOICES : bills
 CLASSES ||--o{ LEDGER_ENTRIES : records
 INVOICES ||--o{ ALLOCATIONS : settles
 LEDGER_ENTRIES ||--o{ ALLOCATIONS : allocates
 SOURCES ||--o{ OPPORTUNITIES : supplies
 OPPORTUNITIES ||--o{ APPLICATIONS : considered
 APPLICATIONS ||--o{ RESERVATIONS : holds
 APPLICATIONS ||--o| CLASSES : confirms
 RECRUITMENTS ||--o{ APPLICANTS : receives
 RECRUITMENTS ||--o{ ASSIGNMENTS : records
 APPLICANTS ||--o{ ASSIGNMENTS : selected
 DOCUMENTS ||--o{ DOCUMENT_SHARES : grants
 BOT_INSTANCES ||--o{ JOBS : executes
 PLANS ||--o{ SUBSCRIPTIONS : grants
 SUBSCRIPTIONS ||--o{ ENTITLEMENTS : enables
```

Mọi tenant table dưới đây có `workspace_id` NOT NULL, PK UUID `id` và UNIQUE(workspace_id,id). FK liên bảng tenant phải composite `(workspace_id, foreign_id)` → `(workspace_id,id)`; FK global chỉ cho identity/plan đã được xác minh. Không lấy workspace ID từ request body. Dùng RLS hoặc tương đương defense-in-depth (G2/G3 phải kiểm chứng pooled connection và worker); service role không bypass mặc định. Workspace PERSONAL/ORG có kiểm tra loại ở service/constraint. Không tự ý join dữ liệu khác tenant để đồng bộ giao lớp; nếu có link tương lai phải là explicit share.

| Bảng | Scope | Cột logic | Ràng buộc |
|---|---|---|---|
| users | global | id, email_normalized, password_hash, status, verified_at, created_at | email_normalized UNIQUE |
| sessions | global | id, user_id, refresh_hash, expires_at, revoked_at, family_id | refresh_hash UNIQUE; user_id -> users |
| workspaces | root | id, kind, owner_user_id, status, version | personal owner UNIQUE WHERE kind=PERSONAL; owner_user_id -> users |
| memberships | tenant | workspace_id, id, user_id, role, status, version | UNIQUE(workspace_id,user_id); user_id -> users |
| profiles | tenant | workspace_id, id, subjects, grade_levels, qualifications, preferences, version | UNIQUE(workspace_id); personal only |
| students | tenant | workspace_id, id, alias, guardian_contact_ciphertext, status, version | minimize identifiers; personal only |
| classes | tenant | workspace_id, id, student_id, application_id, status, version | student_id -> students; application_id -> applications nullable UNIQUE scoped |
| class_revisions | tenant | workspace_id, id, class_id, effective_from, effective_to, price_vnd, billing_policy, version | class_id -> classes; no overlapping effective ranges |
| schedule_rules | tenant | workspace_id, id, class_id, weekday, start_minute, end_minute, timezone, effective_from, effective_to | class_id -> classes; ISO weekday, range checks |
| lessons | tenant | workspace_id, id, class_id, revision_id, obligation_key, start_at, end_at, status, price_vnd, replaces_lesson_id, version | class_id -> classes; revision_id -> class_revisions; replaces_lesson_id -> lessons; uniqueness effective billing obligation |
| busy_slots | tenant | workspace_id, id, start_at, end_at, recurrence, version | end > start; explicit overlap allowed for personal busy only |
| reservations | tenant | workspace_id, id, application_id, start_at, end_at, expires_at, status, version | application_id -> applications; end > start; expiration checked server |
| invoices | tenant | workspace_id, id, class_id, period_key, due_at, amount_vnd, status, version | class_id -> classes; unique scoped class/period/invoice kind as finalized G6 |
| ledger_entries | tenant | workspace_id, id, class_id, kind, amount_vnd, occurred_at, reverses_id, idempotency_key | class_id -> classes; reverses_id -> ledger_entries; append-only; unique scoped idempotency |
| allocations | tenant | workspace_id, id, entry_id, invoice_id, amount_vnd, direction | entry_id -> ledger_entries; invoice_id -> invoices; append-only |
| sources | tenant | workspace_id, id, provider, external_source_id, authority_status, version | unique scoped provider/external_source_id; no live without authority |
| opportunities | tenant | workspace_id, id, source_id, external_message_id, external_class_code, normalized_payload, status, version, item_index | source_id -> sources; unique source/event/item_index (add item_index); code non-global |
| parse_revisions | tenant | workspace_id, id, opportunity_id, parser_version, fields, warnings, created_at | opportunity_id -> opportunities; append-only |
| match_results | tenant | workspace_id, id, opportunity_id, rule_version, calendar_version, decision, reasons | opportunity_id -> opportunities |
| applications | tenant | workspace_id, id, opportunity_id, state, version, confirmed_at | opportunity_id -> opportunities; unique scoped opportunity active application |
| application_events | tenant | workspace_id, id, application_id, from_state, to_state, actor_id, created_at | application_id -> applications; append-only |
| recruitments | tenant | workspace_id, id, code, state, version, requirements | UNIQUE(workspace_id,code); org only |
| applicants | tenant | workspace_id, id, recruitment_id, display_alias, status, version | recruitment_id -> recruitments; org only |
| assignments | tenant | workspace_id, id, recruitment_id, applicant_id, state, version | recruitment_id -> recruitments; applicant_id -> applicants; partial unique active recruitment; same recruitment check |
| documents | tenant | workspace_id, id, object_key, sha256, size_bytes, status, version | unique object_key; owner personal |
| document_shares | tenant | workspace_id, id, document_id, recipient_binding, purpose, expires_at, revoked_at, consent_at | document_id -> documents; authenticated recipient binding; no global access |
| bot_instances | tenant | workspace_id, id, kind, desired_state, actual_state, config_version, stop_epoch | no live default |
| jobs | tenant | workspace_id, id, bot_id, action_key, state, lease_epoch, payload_ref, expected_version | bot_id -> bot_instances; UNIQUE(workspace_id,action_key) |
| outbox_events | tenant | workspace_id, id, event_type, aggregate_id, aggregate_version, payload_ref, created_at, published_at | unique scoped event id; no sensitive payload |
| notifications | tenant | workspace_id, id, user_id, type, resource_id, read_at, created_at | user_id -> users; verify membership on open |
| device_tokens | global | id, user_id, token_ciphertext, platform, revoked_at | user_id -> users; unique token hash |
| plans | global | id, code, version, price_vnd, rights | unique code/version; immutable published |
| subscriptions | tenant | workspace_id, id, plan_id, status, provider, provider_reference, expires_at, version | plan_id -> plans; unique provider/reference |
| entitlements | tenant | workspace_id, id, subscription_id, capability, expires_at | subscription_id -> subscriptions; unique scoped subscription/capability |
| purchase_events | global | id, provider, event_id, verified_at, processing_status | unique provider/event_id; no full receipt in log |
| promotions | global | id, code, version, quota, starts_at, ends_at, conditions | unique code/version |
| redemptions | tenant | workspace_id, id, promotion_id, subscription_id, snapshot, created_at | promotion_id -> promotions; subscription_id -> subscriptions; quota transaction |
| audit_logs | tenant | workspace_id, id, actor_id, action, resource_type, resource_id, result, created_at | append-only minimal metadata; global admin audit separate store |
| idempotency_keys | tenant | workspace_id, id, actor_id, route, key, request_hash, result_ref, expires_at | unique scoped actor/route/key |
| privacy_requests | global | id, user_id, kind, status, created_at, completed_at | user_id -> users; restrict admin access |
| support_tickets | tenant | workspace_id, id, actor_id, status, category, created_at | access scope + audited temporary grants |

## Kiểu, index và migration
UUID opaque; date cho ngày hiệu lực, timestamptz cho instant; integer VND bigint có CHECK >0 khi receipt; boolean/enum/check cho state; version int tăng mỗi mutation. JSONB chỉ cho payload/schema version, không thay thế relation chính. Index `(workspace_id,status)`, `(workspace_id,class_id,effective_from)`, `(workspace_id,start_at,end_at)`, `(workspace_id,created_at)`, unique scoped external ID/idempotency. Audit có retention/partition khi đủ tải. FK delete RESTRICT với ledger/history; deletion service xử lý dữ liệu cá nhân và retention ngoại lệ.

G2 dựng schema auth/workspace trước, mỗi giai đoạn chỉ thêm bảng cần thiết. G1 là logical design, chưa có migration SQL production hoặc kiểm chứng constraint bằng PostgreSQL. G2 cần ADR RLS và Prisma composite key, migration forward/rollback, constraints SQL cho partial/exclusion indexes, transaction lock theo workspace và race tests. Các cột phụ thuộc chi tiết billing/storage phải bổ sung trong G6/G11/G14, không dùng model này như schema production nguyên xi.
