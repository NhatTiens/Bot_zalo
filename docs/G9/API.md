# G9 API — /api/v1/tutor-bot
Every route uses Bearer access token and X-Workspace-Id, restricted to personal workspace owner. Existing rate limits. All results local; no network actions.

| Method | Path | Request |
|---|---|---|
| GET | /config | returns settings, version, externalActions:false |
| PUT | /config | entire settings object, If-Match: "version" (initial "1") |
| POST | /stop | no body; disables matching and draft |
| POST | /simulate | {message,group,sender}; returns items, listing, subject, decision, identity |
| POST | /history | same input; persist initial decision only, deduplicate |
| GET | /history | optional limit/cursor (UUID) |
| POST | /draft | {message,group,sender,subject,code,confirm:true}; returns DRAFT_ONLY, text, delivered:false |

Example settings (synthetic, not personal configuration):
```json
{"enabled":true,"groups":["synthetic-g"],"senders":[],"roles":["SV"],"gender":"NAM","subjects":["Toan"],"grades":[11],"modes":["ONLINE"],"areas":[],"experienceYears":2,"minSession":200000,"minHourly":0,"minMonth":0,"maxFee":30,"defaultFee":30,"prioritizeFree":true}
```
`senders=[]` permits any supplied sender within allowed group. `groups=[]` denies all. Source IDs are manual assertions, not verified provider identifiers. Subject vocabulary: Toan, Van, Anh, Ly, Hoa, Sinh, Su, Dia, Tin, Python, Cpp, DSA, SQL, PLC. Role SV/GV/GSTN. Gender null/NAM/NU. Experience years 0–80. Schedule uses ISO weekdays 1–7 and minute of day; interval end exclusive. `checkedUntilExclusive` is 28 days after `checkedFrom`. `MATCHED`, `REVIEW`, `REJECTED` and machine reason arrays. No external delivery or actual application. Duplicate history returns original decision status/id; call simulate for current status. `stop` changes config version and blocks draft, not a provider disconnect (no provider connected).
