# G3 — Authentication & Multi-tenant (v0.4.0 RC)
Baseline: G2 v0.3.0 RC checksum verified. User marked all G2 checklist items; no independently supplied runtime log. G1 documents unchanged. Greenfield, no production or Zalo integration.

## Scope and acceptance
| ID | Deliverable | State |
|---|---|---|
| G3.1 | register pending account; generic ACK | source, runtime pending |
| G3.2 | verify one-time email proof and set chosen password | source, local mail only |
| G3.3 | login active verified account | source |
| G3.4 | salted async scrypt N=2^17 r=8 p=1 | unit pass |
| G3.5 | opaque bearer 15 minutes, SHA-256 hash stored | source + unit |
| G3.6 | refresh rotation, replay revokes family, 30 day absolute expiry | source + unit; DB race pending |
| G3.7 | forgot generic ACK; no email network | source |
| G3.8 | reset one-time, revoke all sessions | source |
| G3.9 | device session labels and listing | source; device label untrusted, not fingerprint |
| G3.10 | remote session revocation, logout | source |
| G3.11 | personal workspace on verify transaction | source |
| G3.12 | org create, list | source |
| G3.13 | owner-only staff management, non-owner roles | source + unit |
| G3.14 | invite existing user ID, accept, role/revoke with If-Match | source; owner transfer not implemented |
| G3.15 | transaction-local RLS, workspace actor check | static + integration written |
| G3.16 | identity and workspace audit metadata | source |
| G3.17 | reauth, queued export/delete, deletion pending & revoke | partial; actual fulfillment, consent and org ownership resolution pending |
| G3.18 | security unit tests, negative HTTP cases | local pass; external audit pending |
| G3.19 | real HTTP + PostgreSQL integration | written, not run |
| G3.20 | acceptance | RC, not stable |

## ADR decisions
- Opaque access and refresh tokens instead of JWT: all protected requests check user status and session server-side; no signing key at this stage. Token prefix + UUID routing + 256-bit random secret, SHA-256 hash at rest. Raw tokens only in response to authenticated flows or local mail proof; clients must store securely and serialize refresh. No grace period: reuse revokes family even if duplicate legitimate request. Absolute refresh lifetime 30 days, not extended on rotation.
- Node crypto scrypt fallback avoids adding native dependency. Parameters from OWASP Password Storage Cheat Sheet (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). At most two simultaneous derivations per process; measure memory/capacity before pilot. Rate limits local/process/IP and email per action; not distributed, not production defense. No proxy trust. Password 12–128 chars; never trim. Real email sender and abuse hardening required before public service.
- Email verification requires `password` in addition to G1 `token`: verified mailbox holder chooses password, avoiding pre-registration attacker choosing it. Register validates but does not retain password. Existing active account is not overwritten. Proofs expire 24h verification, 30m reset, 5m reauth; consumed once, same-kind outstanding proofs consumed on redemption. Local operator retrieves dev mail file; never email real user. Generic ACK is not a guarantee of identical timing; mail filesystem errors can differ. See OWASP Forgot Password Cheat Sheet https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html.
- `app.user_id`, `app.email`, `app.workspace_id` are transaction-local scopes under trusted backend. RLS is defense in depth, not protection if runtime DB role or backend is compromised (role can set custom GUCs). User-level locks serialize password/reset/session mutations; workspace lock serializes staff changes, with role/status reread. No provider I/O in transaction. G2 internal repository remains for future use, no untrusted actor input should reach it.
- Owner is sole staff administrator in G3; invited member has no org access until accept; owner cannot revoke/demote self. Invitation by existing user's UUID (share explicitly); no global user directory. Ownership transfer requires future consent workflow; DELETE request from org owner is blocked with support-resolution message (no support workflow yet, production blocker). Managers and other roles gain scoped domain permissions in G4/G12; no platform admin routes/MFA until G13 (FR-022).
- Privacy export/delete requests persisted with idempotency key; DELETE immediately sets DELETION_PENDING and revokes sessions. This is NOT account deletion or fulfilled export. No worker yet. G7/G13 implement data inventory/export expiry/erase/tombstone and support; consent retention and ownership transfer outstanding before release. Deletion replay after revoke is unauthenticated and returns 401; no duplicate job. No bot yet, no external action.
- G1 logical model kept as baseline; G3 adds 3 physical tables (auth_challenges, privacy_requests, identity_audit), extends sessions, workspaces, users status. The 9 physical tables are incremental, not 41 complete. See migration SQL. `SUPPORT` is included in physical roles from G2; G1 API enum lacked it; G3 contract explicitly includes it. List caps documented below. No dependency versions changed from G2, backend lock not yet generated.

See [API](API.md), [RUNBOOK](RUNBOOK.md), [VERIFICATION](VERIFICATION.md).
