# G6.1 API contract supplement
Prefix `/api/v1/finance`. All routes Bearer token + X-Workspace-Id; POST monetary/package creation/consumption require unique Idempotency-Key (>=16 chars); PATCH uses If-Match quoted version. Existing G6 routes preserved. POST defaults 201, GET/PATCH 200. Invalid 400, unavailable 422, stale version 412, conflict 409, unauthorized 401, other scope 404. 

| Method / Path | Body/query | Result |
|---|---|---|
| POST /reversals | entryId, reason | full compensating entry |
| POST /surcharges | invoiceId, amountVnd, reason | adjustment entry |
| POST /closes | period YYYY-MM | immutable cash snapshot |
| GET /closes/:period | — | existing snapshot |
| GET /dashboard | period | standard forecast totals, missing/excluded classes |
| POST /packages | classId, startsOn, expiresOn, sessions | contract + invoice reference |
| GET /packages | classId | package list |
| GET /packages/:id | — | count/remaining/status |
| POST /packages/:id/uses | date, start (minute of original lesson) | usage record |
| GET /packages/:id/uses | — | usage history |
| PATCH /packages/:id/extend | expiresOn | updated package |
| PATCH /packages/:id/cancel | none | cancelled package |

Package price from class revision effective at startsOn. Dates YYYY-MM-DD. `remaining` is nominal unused count, not guaranteed refundable. Expired package cannot consume lesson outside validity. Package invoice can accept normal receipt/allocation/refund/discount and surcharge. On cancellation, financial settlement remains explicit. `invoice.amountVnd` stays original face; optional `surchargeVnd` is net surcharge and `outstandingVnd` reflects adjustments. `summary` gross due includes surcharge. Current balances may differ from locked snapshot. 
