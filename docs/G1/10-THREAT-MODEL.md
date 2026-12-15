# G1.10 — Threat model (STRIDE)
Trust boundaries: mobile/web ↔ HTTPS API ↔ domain/database; API ↔ queue/worker; API ↔ private storage/scan; worker ↔ provider được duyệt; admin ↔ admin API; backups ↔ vault. Không có external Zalo trong G1. DFD: user input → validate/authz → domain transaction + outbox → queue → worker scoped job → mock result → notification inbox; CV đi quarantine → scan → private storage → authenticated recipient.

| ID | STRIDE / threat | Impact | Control | Verification | Owner/phase |
|---|---|---|---|---|---|
| T01 | S: stolen refresh token | high | rotation, hash, reuse revoke, secure storage | AT-FR-001 | G3 |
| T02 | E/I: IDOR tenant | critical | server membership, composite FK, RLS/defense | AT-NFR-002 | G3 |
| T03 | T: amount/ledger tamper | critical | integer, immutable entry, txn, reconciliation | AT-FR-008 | G6 |
| T04 | T: race schedule/assignment | high | workspace serialization, unique active assignment | AT-FR-006/020 | G5/G12 |
| T05 | R: denied action/no audit | high | correlation IDs, append-only metadata, actor | AT-FR-022 | G13 |
| T06 | I: CV link leak/malware | critical | private bucket, scan, recipient binding, revoke | AT-FR-018 | G11 |
| T07 | D: queue flood / API abuse | high | quotas, bounded payload, rate limit, backpressure | AT-FR-016/NFR-005 | G10/G15 |
| T08 | E: compromised admin | critical | MFA, least privilege, reauth, audited temporary access | AT-FR-022 | G13 |
| T09 | T: replay/worker split brain | critical | durable action key, fence, unknown state | AT-FR-016 | G10 |
| T10 | I: secrets in recovery/log | critical | no legacy session, secret scan, vault, redaction | AT-NFR-002 | G2/G3 |
| T11 | T: forged store webhook | high | verify provider, unique event, reconcile | AT-FR-023 | G14 |
| T12 | I: children data/push | critical | minimize, consent assessment, generic payload | AT-FR-019/025 | G11/G3 |
| T13 | D: disk loss / restore deleted data | critical | offsite encrypted backups, restore tombstones | AT-NFR-004 | G7 |
| T14 | E: unsupported provider automation | critical | NO_GO live by default, authorization evidence, mock | AT-FR-017 | G10 |
| T15 | T: untrusted parser instructions | high | input is data; no tool execution; deterministic rules | AT-FR-012 | G9 |
| T16 | I/E: SSRF via file URL | high | server-issued object ID only, no arbitrary fetch | AT-FR-018 | G11 |
| T17 | T: stale offline sync | high | cache read-only, versions, server authz | AT-FR-011 | G8 |
| T18 | S: third-party SDK/supply chain | high | pin lockfile, SBOM, dependency/secret scan, review | AT-NFR-006 | G2/G15 |

Residual risk: provider permission, legal assessment, mobile device security, external dispatch atomicity cannot be guaranteed by design alone. No critical/high unresolved at commercial gate. Incident playbook: stop affected scope, revoke sessions/keys, preserve minimal evidence, assess affected tenants/legal notification duties, restore known-good, postmortem and regression. Do not log raw student data.
