# G7 data API
Prefix `/api/v1/data`. All endpoints require `Authorization: Bearer <access>` and `X-Workspace-Id` for the caller's personal workspace. POST default 201; GET 200; no-store. `POST /api/v1/auth/reauth` with password returns `reauthProof` (fresh one-time token, 5 min). Use a fresh proof for each export/apply. Do not print tokens or export body into shared logs.

| Method | Path | Body | Result |
|---|---|---|---|
| POST | /export | {reauthProof, format?: json or xlsx, includeContacts?: boolean} | JSON envelope or .xlsx bytes |
| POST | /privacy-export | {reauthProof, format: json, includeContacts: true} | JSON personal data including contact if available |
| POST | /import/preview | {document: starter object} | digest, counts, priceTotalVnd, canApply, alreadyImported, warnings |
| POST | /import/apply | {document,digest,confirmation: IMPORT_STARTER,reauthProof} | digest, counts, alreadyImported |
| GET | /privacy/requests/:id | none | own request id/kind/state/date (active user) |

JSON `sha256` is SHA-256 over G2 canonical serialization of `data` only; not a signature. XLSX manifest references source JSON hash, not the ZIP byte hash. File may contain private data even without contacts; protect in storage. `BigInt` values use decimal strings and date values are ISO. XLSX cells all text to prevent Excel precision loss and formula injection; use JSON for exact programmatic sums. 401 proof invalid/reused; 404 scope mismatch; 409 modified plan/nonempty workspace; 413 cap exceeded; 422 unsupported starter/schema. Validation may return 400 for malformed input. No raw full backup import endpoint.

Starter example `migration-tools/starter.example.json`. Client must show warnings, confirm exact digest, refresh calendar completeness; no source financial data imported. `alreadyImported` means matching starter document committed before, not validation of current edited data. API returns no direct assignment/notifications. Export is synchronous, no asynchronous request job; old G3 request lifecycle is separate.
