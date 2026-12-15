# G4 API — /api/v1
All routes require Authorization: Bearer <accessToken> and X-Workspace-Id: UUID of active PERSONAL workspace owned by actor. Invalid input 400; invalid/expired token 401; not owned/not found/ORG 404; conflict 409; stale If-Match 412; unsupported policy 422; rate 429; unavailable encryption key 503. Generic error envelope from G2. Never include secrets in log. POST = 201; GET/PUT/PATCH/DELETE = 200. Lists `{items,nextCursor}`; limit 1–100 default 25; cursor UUID, q max 100 (student alias or class name/student alias), status exact enum. Reuse same filters while paging. Response version integer; send If-Match header as quoted integer (e.g. `"2"`). Create/actions require Idempotency-Key 16–128 chars.

| Method/path | Body/query | Output |
|---|---|---|
| GET /profile | — | Profile, version |
| PUT /profile | ProfileInput; If-Match | Profile |
| GET /students | limit,cursor,q,status ACTIVE/ARCHIVED | Student list (no contact) |
| POST /students | StudentInput; key | Student summary |
| GET /students/:id | — | Student detail incl optional contact |
| PUT /students/:id | StudentInput; If-Match | Student summary |
| DELETE /students/:id | If-Match,key | accepted true (archive) |
| GET /classes | limit,cursor,q,status ACTIVE/PAUSED/ENDED | Class list |
| POST /classes | ClassInput; key | Class summary |
| GET /classes/:id | — | Class summary |
| PUT /classes/:id | ClassInput; If-Match | Class summary (rename only) |
| DELETE /classes/:id | If-Match,key | accepted true (end) |
| GET /classes/:id/revisions | limit,cursor | Revision list |
| POST /classes/:id/revisions | RevisionInput; If-Match,key | Revision |
| PATCH /classes/:id/status | {status}; If-Match,key | Class summary |
| GET /classes/:id/status-history | limit,cursor | Status event list |

ProfileInput required: `{subjects:[],gradeLevels:[],qualifications:[],gapMinutes:30,includeMakeupsInMatching:false,timezone:"Asia/Ho_Chi_Minh"}`. Optional experienceYears (0–80), teachingModes (ONLINE/OFFLINE array), areas (string array). Arrays max 100 entries, max 200 characters each. Full PUT; unknown keys rejected. Profile adds version.
StudentInput `{alias:"Student A",guardianAlias:"Guardian A",guardianContact:"synthetic"}`; only alias required, max 200; guardian alias max 100, contact max 200. Optional fields omitted retain on update, explicit null clears. Summary id, alias, guardianAlias, status, version. Detail adds guardianContact (null if absent). Contact storage requires GUARDIAN_CONTACT_KEY.
ClassInput `{studentId:"<uuid>",name:"Toán 11",startDate:"2026-12-10",priceVnd:200000,billingPolicy:"EARNED_SESSION"}`. Name max 200. Local calendar date strict 1900–2100. Price integer max 9000000000000000; min 1. Policy ADVANCE_MONTH/EARNED_SESSION only. Class summary adds id/status/version. PUT must retain studentId/startDate/priceVnd/billingPolicy from current summary, only name can change.
RevisionInput `{effectiveFrom:"2027-01-01",priceVnd:250000,billingPolicy:"EARNED_SESSION"}`. Example date must be changed to after local today and last revision when testing. Revision response id,effectiveFrom,effectiveTo (null open),priceVnd,billingPolicy,version. Adding revision increments class version (GET class again before next action). Status event id,status,effectiveDate,classVersion,createdAt. G4 no lesson scheduling, invoice, payment or automatic bot operations.
