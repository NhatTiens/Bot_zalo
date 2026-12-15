# G6 Finance HTTP contract
All routes `/api/v1/finance`; Bearer access token + `X-Workspace-Id` required. Personal owner only. Currency VND positive integers for writes, bounded signed totals for reads. POST financial mutations require `Idempotency-Key` >=16 characters except invoice issue (unique obligation; repeated call adds only newly due items). No real transfer is performed. `occurredOn` local ISO date not after today. Standard error envelope: code/message/requestId.

| Method | Path | Parameters / body |
|---|---|---|
| GET | /preview | classId, period YYYY-MM; live gross projected, elapsed, earned, estimatedDue, missingDates, warnings, charges, invoices, reconciliationInvoiceIds, unissuedDueVnd |
| POST | /invoices/issue | {classId,period}; 201 {createdIds,items,reconciliationInvoiceIds} |
| GET | /invoices | optional classId, period, limit, cursor; paginated items |
| GET | /invoices/:id | invoice + current balance + allocations |
| POST | /receipts | {classId,amountVnd,occurredOn,invoiceId?}; absent invoiceId = unallocated credit |
| POST | /allocations | {receiptId,invoiceId,amountVnd}; same class; no new cash |
| POST | /refunds | {receiptId,amountVnd,occurredOn,invoiceId?}; refund allocated to specified invoice, or unallocated if absent |
| POST | /discounts | {invoiceId,amountVnd,reason}; amount <= outstanding, noncash |
| POST | /expenses | {classId,amountVnd,occurredOn,category:PLACEMENT_FEE or TEACHING_EXPENSE} |
| GET | /ledger | optional classId, from & until (both or neither), limit,cursor; immutable history |
| GET | /credits | classId; receipt credits and totalCreditVnd |
| GET | /summary | from,until (exclusive, <=366 days), optional classId; cashNetVnd, netAfterExpensesVnd, dueInRange, allOutstanding, creditVnd, asOf, balanceBasis |
| GET | /reminder | classId,period; manual draft based only on issued outstanding, externalActions:false |

Invoice status derived from outstanding, not writable. Amounts cannot over-allocate; 409 on conflict/replay mismatch. 404 for out-of-scope IDs. 422 incomplete schedule for session invoice issuance, mixed monthly policy/price, oversized/unsafe aggregate. 400 malformed fields or date. 401 invalid token. Pagination follows G3. Reminder is not a payment demand based on live estimates. Summary aggregates actual entries and issued invoices only; do not confuse it with projected income. Report full month/quarter/year by supplying dates, e.g. 2026-01-01 to 2027-01-01. No transfer/deletion endpoint. G1 baseline API file unchanged; this phase-specific contract supplements it; runtime Swagger exported on user machine.
