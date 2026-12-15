# G5 API contract — `/api/v1/calendar`

All requests: `Authorization: Bearer <access>`, `X-Workspace-Id: <personal UUID>`. Dates YYYY-MM-DD (VN), times integer minutes 0–1440; `until` exclusive. Use `If-Match: "n"` where specified; `Idempotency-Key` random UUID on mutating create/replay routes. Status 400 invalid input, 401 expired auth, 404 missing/other workspace, 409 conflict, 412 stale version, 422 horizon/incomplete/cap, 429 limiter. POST default 201, GET/PUT/DELETE 200. Errors include safe code/message/requestId. No external sends.

| Method/path | Body/query | Concurrency |
|---|---|---|
| GET /rules | limit,cursor | page |
| GET /rules/:id | — | immutable revision |
| POST /rules | classId,effectiveFrom,slots[] | class If-Match + key; initial only |
| PUT /rules/:id | same | latest rule id, class If-Match + key; append |
| DELETE /rules/:id | classId,effectiveFrom | latest, class If-Match + key; append empty |
| GET /busy | limit,cursor | page |
| GET /busy/:id | — | row |
| POST /busy | from,until,weekdays,start,end,label?,allowOverlap? | key |
| PUT /busy/:id | same | busy If-Match; future records only |
| DELETE /busy/:id | — | busy If-Match + key; archive future |
| GET /events | from,until | events + missingScheduleDates |
| GET /lessons | from,until | only lesson/makeup + missingScheduleDates |
| POST /check | slots[] dated | all slots; matching profile; read-only |
| POST /availability | date,start,end,duration | read-only; future only |
| PUT /lessons/:id/attendance | classId,date,start,status | lesson If-Match (1 initially), URL-encoded id |
| POST /makeups | exceptionId,slot | exception If-Match + key |
| PUT /makeups/:id/attendance | status | exception If-Match; after end |
| DELETE /makeups/:id | — | exception If-Match; future planned only |
| GET /reservations | limit,cursor | derived EXPIRED |
| POST /reservations | slots[],ttlMinutes | key; atomic |
| DELETE /reservations/:id | — | reservation If-Match + key |

## Examples (synthetic dates, replace with future date on testing)
`POST /rules`: `{"classId":"<uuid>","effectiveFrom":"2026-12-14","slots":[{"weekday":1,"start":450,"end":540},{"weekday":3,"start":1170,"end":1260}]}`; returns rule id, effectiveFrom, slots, classVersion. GET rule does not return current classVersion; fetch `/api/v1/classes/:id` for that version.

`POST /check`: `{"slots":[{"date":"2026-12-14","start":570,"end":660},{"date":"2026-12-16","start":540,"end":630}]}` → `available`, `conflicts` (candidate index/otherId/kind), `gapMinutes`, `makeupsExcluded`, `checkedUntil`. At 30 minutes gap, 29 is conflict, 30 is not. Check is not a guarantee beyond supplied dates; 422 if incomplete or beyond horizon. Conflict list capped at 1000.

`POST /availability`: `{"date":"2026-12-14","start":420,"end":720,"duration":90}` → available windows (not necessarily individual 90-min starting times), gap and warning.

`POST /reservations`: `{"slots":[{"date":"2026-12-14","start":570,"end":660}],"ttlMinutes":15}` → id, slots, expiry UTC timestamp, ACTIVE/EXPIRED/RELEASED, version, makeupsExcluded. Release does not create class. Replay reads current resource, not frozen original response.

Lesson item: `id` composed of class UUID, date and start; kind LESSON, classId, date, start, end, attendance, originalKey, version. Makeup uses exception UUID as id and shared originalKey. Busy/reservation items contain kind/id/date/start/end. No financial totals. Active status events resolved by date then classVersion.

G1 OpenAPI baseline remains unchanged; G5 routes extend its contract (availability, events, reservations, makeup attendance/cancel). Runtime Swagger generated via `npm --prefix apps/api run openapi` after successful full backend build. Documentation here is the detailed G5 contract, runtime Swagger has route discovery only for manually validated bodies.
