# API — all under /api/v1/tutor-applications
Authorization: Bearer <access>; X-Workspace-Id: personal workspace UUID. JSON content type. Mutations on existing application require If-Match: "<version>". No external actions.

| Method | Path | Body |
|---|---|---|
| POST | / | message, group, sender, code, subject, submittedManually:true, confirmTerms:true, ttlMinutes:1..120 |
| GET | / | optional limit and cursor query |
| GET | /:id | none |
| POST | /:id/renew | ttlMinutes, confirmStillWaiting:true |
| POST | /:id/cancel | confirmCancel:true |
| POST | /:id/assign | studentId, name, startDate YYYY-MM-DD, confirmAssigned:true, feeBasisVnd integer |
| POST | /:id/fee-paid | occurredOn YYYY-MM-DD, confirmPaid:true |

POST 201 (including exact-source replay). GET 200. 400 invalid fields; 404 missing or unauthorized workspace resource; 409 conflict or invalid state; 412 stale version; 422 calendar incomplete or other bounded rule error. Never retry mutation with updated version automatically: fetch and inspect current state. Source stores code/subject/group/sender and source hash, not original message. Status WAITING/EXPIRED/ASSIGNED/CANCELLED; EXPIRED is derived from reservation, not a persisted terminal status. Assignment estimate fields: period, scheduledSessions, grossVnd, feeVnd, netVnd, feeBasisVnd, estimateOnly. feeEntryId indicates a linked historical expense, not proof of unreversed payment. No delivery fields indicate successful Zalo action: delivered:false, externalActions:false always.
