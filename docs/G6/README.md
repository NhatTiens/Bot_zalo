# G6 — Finance Engine v0.7.0 RC
Greenfield; G5 checksum verified. Owner marked G5 acceptance checklist; actual G5 runtime log not supplied in this turn. G6 inherits G4.1 and G5. No real data or external actions. This is a development release candidate, not production.

## 1. Scope and accounting decisions
- VND integer only, use bigint for arithmetic, bound JSON amounts to 9,000,000,000,000,000. Reject overflow instead of rounding totals. Hourly fee rounded half-up once for each original session.
- `ADVANCE_MONTH`: flat fee for a calendar month with at least one active day or recorded billable period. Due on first relevant day of month; no automatic prorating for start, pause or free absence. Explicit discount to change obligation. New revisions involving monthly policy must start on day 01; old mixed monthly revisions require manual reconciliation (HTTP 422). Initial class may start mid-month. Session/hour price revisions use the original lesson date. `EARNED_SESSION` and `EARNED_HOUR` due once the scheduled (or makeup) lesson ends, including PLANNED after end, in accordance with legacy elapsed-session policy. `earnedVnd` counts only recorded ATTENDED or ABSENT_CHARGED after the session ends. Do not call elapsed money confirmed income.
- `projectedVnd`: live estimated gross fee for service month; `elapsedVnd`: elapsed eligible fee; `earnedVnd`: confirmed teaching/chargeable absence; `estimatedDueVnd`: expected due from current calendar, not issued invoice total. Monthly earned splits monthly rate over original scheduled lessons, distributing remainder deterministically; this is a live operational estimate, not a locked accrual report. Missing dates are disclosed. Per-session/hour issuance fails if schedule incomplete; monthly fixed price can issue independently of schedule, with warnings visible in preview.
- A free absence generates no per-session charge unless linked makeup is billable. Use original lesson key, original revision and original duration for makeups (even if makeup duration differs or crosses month). Service period is the original month; due date is actual makeup end date. No duplicate charge for makeup. A monthly absence does not automatically reduce fixed fee; explicitly discount as agreed.
- Invoices immutable, unique `(workspace,class,obligationKey)`: one fixed month or one due lesson. Issue adds newly eligible obligations, not future per-session charges. Same input may issue additional newly due lessons later, but cannot create same obligation twice. If schedule/attendance later differs, preview returns reconciliation invoice IDs; do not silently rewrite existing invoice. A human must decide adjustment. Discount only up to remaining balance; refund allocated money first if needed. No automatically fabricated payments.
- Receipt may be recorded unallocated; allocate credit explicitly to another invoice of same class. Receipt, refund, discount and expense are append-only. A refund references a receipt, and either reverses an amount allocated to one invoice or returns unallocated credit. For multiple invoices submit separate operations. Refund cannot exceed available amount. Expenses are class-specific (`PLACEMENT_FEE`/`TEACHING_EXPENSE`), not payment to platform. Discount is noncash. No cross-class credit transfer.
- `cashNet = receipts - refunds` for cash dates; `netAfterExpenses = cashNet - expenses`. `outstanding = invoice face - discounts - net allocations`. Credit is unallocated receipt money, separate from debt. Reports over [from,until) up to 366 days; balances are **current** balances, not retrospective as-of historical balances. Due-in-range by due date, not service month. Class preview uses service month; cross-month makeup may appear in different due-date report. Finance API never sends reminders; draft text only.
- All business access through existing authenticated Personal Workspace transaction with user/workspace row lock; application checks balances and writes ledger + allocations + audit + idempotency together. SQL scoped FKs, uniqueness, RLS, runtime INSERT/SELECT only. Aggregate money limits enforced in service under lock, not independent SQL triggers. Keep finance idempotency records until financial retention policy permits deletion; expiry set to 2100 as a development safeguard (future cleanup must exclude these records). No financial data in logs.

## 2. Work status (G6.1–28)
| Item | Status |
|---|---|
| 1 domain; 2 per session; 3 monthly; 4 per hour | implemented |
| 5 packages | deferred: explicit entitlement/expiry/remaining sessions/cancellation/rollover agreement needed |
| 6 advance; 7 elapsed session; 8 partial; 9 multiple receipts | implemented |
| 10 ledger; 11 invoices; 12 price snapshot | implemented (monthly invoice snapshot; per-lesson estimate still live) |
| 13 absence; 14 makeup; 15 refunds; 16 discounts | implemented; no general reversal of discount or expense yet |
| 17 carry credit | implemented as explicit same-class unallocated receipt allocation; no package/automatic carry |
| 18 outstanding; 19 placement fee; 20 teaching expense; 21 net cash | implemented |
| 22 reports | date range monthly/quarterly/yearly cash + current outstanding; no historical as-of ledger close, aggregate projection dashboard deferred |
| 23 history; 24 API; 25 migration | implemented source |
| 26 regression | see verification |
| 27 integration; 28 acceptance | user Windows test pending |

## 3. Database
Three new models: `FinanceInvoice`, `FinanceEntry`, `FinanceAllocation`. 21 total. Existing four migrations unchanged. New migration extends billing policy and revision composite unique, creates tables with RLS and append-only runtime grants. Database owner can still manage schema for migrations and test cleanup. Audit records refer to resource IDs only. Prisma validate and PostgreSQL migration must run on user machine.

## 4. Limits and release gates
No official tax invoice/e-invoice, online payment, real transfer, payment gateway, frontend, automatic Zalo reminder or package contract. No automatic close/reopen of finance periods, surcharge, expense/discount reversals, full historical as-of accounting, or bulk export; package and correction policy must be specified in G6.1 before claiming full G6 plan; export/import G7. Legacy localStorage not imported. Missing schedule can make preview partial; UI must show warning. Financial source cannot silently assume paid or attended. User marked G5 checklist; G6 runtime evidence not available at packaging; security/CI/recovery audit remains separate. See API, RUNBOOK, VERIFICATION.
