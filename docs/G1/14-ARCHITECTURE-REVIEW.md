# G1.14 — Architecture review & acceptance report

## ADR decisions (design baseline, awaiting owner approval)
| ADR | Decision / reason | Alternative rejected / tradeoff |
|---|---|---|
| 001 | Greenfield root; reference only | migration-in-place risks old production |
| 002 | Modular monolith NestJS + independent workers | microservices premature complexity |
| 003 | PostgreSQL canonical, scoped composite FK, RLS feasibility G2 | JSON/localStorage unsuitable for concurrent SaaS |
| 004 | Free management independent from bots/billing | paywall data violates product scope |
| 005 | Flutter/Riverpod; React Admin; Caddy/Docker Compose | native x2/Kubernetes cost premature |
| 006 | ISO weekday/date/timezone, VND integer, revisions | float/overwrite historical records rejected |
| 007 | Optional import via dry-run, new clean data default | mandatory migration rejected |
| 008 | No live capability by default; mock/manual fallback | legacy session reuse and unsupported automation rejected |
| 009 | Append-only finance ledger and atomic confirm | mutable total and split writes risk data corruption |
| 010 | Outbox + action keys + fencing, unknown no blind retry | exactly-once external cannot guarantee |
| 011 | CV private quarantine, authenticated shares | public URLs rejected |
| 012 | Store billing conditional by policy/storefront | default external payment not assumed |
| 013 | Workspace authority from server; version/idempotency contracts | trust client tenant/header alone rejected |
| 014 | Build thin vertical slices; QA per phase | all modules before testing rejected |

## Review findings & follow-ups
- Critical: live personal Zalo capabilities not verified; explicitly NO_GO_LIVE. This does not block core G2–G9; blocks any real integration/marketing of that capability.
- High: legal basis, children data, retention and cross-border review require expert/owner sign-off before real personal data pilot. No legal certification.
- High: G1 logical ERD and OpenAPI baseline need physical migration/ORM and provider contracts in G2+; no PostgreSQL executed. SQL constraints, transaction/RLS tests mandatory.
- Medium: mobile store accounts, signing, actual purchase provider, pricing and trademarks are unresolved; release gates assigned G8/G14/G15.
- Medium: L-ng source not re-cloned; salary behavior grounded in Blueprint/G0 notes. Golden finance comparison against verified source/export required before G6/G7 acceptance.
- Medium: G0 state machine intentionally differs from G1; do not treat old demo transitions as production. Implement G1 versioned contract at G9.

## G1 exit criteria
| Item | Status |
|---|---|
| G1.1–G1.10 design artifacts | COMPLETE / draft for owner |
| G1.11 capability research | COMPLETE, live BLOCKED/CONDITIONAL |
| G1.12 store feasibility | COMPLETE desk research, real store approval pending |
| G1.13 traceability and test plan | COMPLETE; product tests planned |
| G1.14 architecture review | COMPLETE internal review; owner approval pending |
| G1 local validation and G0 regression | see VERIFICATION-G1.md |

G1 documentation prepared and internally reviewed. Owner approval is not assumed. Proceed to G2 local development after owner accepts baseline; G2 must not activate live Zalo, import real data or deploy production. External approvals remain gates for relevant later features, not reasons to block core greenfield development.

## G2 implementation handoff (sequenced)
1. G2.1 bootstrap NestJS + TS strict, workspace scripts, pinned lockfile, verify supported runtime and dependencies.
2. G2.2 PostgreSQL dev/test isolated and Prisma schema auth/workspace minimal; migration and seed synthetic only.
3. G2.3 config validation, secret injection, loopback development, structured errors and request correlation.
4. G2.4 /health/live and /health/ready; readiness fails on DB outage; OpenAPI generated and compare G1 subset.
5. G2.5 repository/transaction patterns, composite FK, tenant context/RLS spike; G3 builds actual auth/RBAC.
6. G2.6 CI lint/typecheck/unit/integration/security checks, staging compose, backup/rollback notes.
7. G2.7 run all G0/G1 and new tests; record actual DB and CI evidence; no production deployment.

Definition of Ready: requirement ID, schema, permission, positive/negative test, dependency. Definition of Done: implementation, automated tests, review, docs, migration/rollback, evidence; no hidden production action. Maintain ADR history instead of changing G1 silently.
