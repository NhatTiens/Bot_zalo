# G10 API
Prefix `/api/v1/tutor-worker`, requires verified Bearer access token and `X-Workspace-Id` of owned ACTIVE PERSONAL workspace. G3 auth/rate limit and RLS remain active. POST defaults 201, GET/PUT 200. Error envelope unchanged.

| Method | Path | Body / result |
|---|---|---|
| GET | /control | enabled, version, heartbeatAt, botEnabled, capabilities |
| PUT | /control | `{ "enabled": true }`, If-Match: `"1"` on first change; increments version; false pauses |
| POST | /jobs | `{ "source":"MANUAL_IMPORT", "eventId":"evt-1", "group":"synthetic-g", "sender":"synthetic-s", "message":"BH123. Toán 11...", "authorized":true }`; returns id, status, duplicate, externalActions=false |
| GET | /jobs | `limit` 1–100, `cursor` UUID; items, nextCursor; no message, digest, lease token or fingerprint |
| GET | /inbox | same pagination; only notificationCount > 0; result IDs/statuses, readAt |
| POST | /inbox/:id/read | no body; idempotent mark read |

G9 config must be enabled and group/sender allowlisted. `authorized` is explicit user's attestation, not independently verified provider permission. Event ID scoped by source type + group + workspace. Identical replay works even paused, changed content returns 409. Unknown sources rejected. New events while paused return 409; unauthorized group/sender returns 403. Worker/job history limit 422. Worker process control and bot stop are separate; either disable blocks new work. Stop during a lease before process releases lease and returns to pending, no bot evaluation. New jobs after resume use current config; revoked sources dead-letter. Running jobs recover after lease expiry. `DEAD` reason safe enum; raw message erased. No resend endpoint or external provider calls.

Internal trusted runner `claim`, `process`, `failure`, `tick` are not HTTP routes. Database transaction lock order owner then workspace. Claims contain fencing token; only matching unexpired lease can finish. Successful G9 history + job completion + inbox are atomic. Notifications are not external deliveries.
