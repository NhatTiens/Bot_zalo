# G5 — Smart Calendar Engine, v0.6.0 RC

Baseline: G4 v0.5.0 plus the exact G4.1 identity integration-test hotfix. User supplied evidence of four prerequisite build/migration commands and G2–G4 integration 3/3 PASS. Previous SQL migrations and G1 files remain byte-for-byte unchanged. New G5 runtime gate is not yet passed.

## Scope / decisions
- Calendar uses Vietnam civil dates and minutes after midnight (ISO weekday Monday=1…Sunday=7); intervals half-open. End=1440 allowed; crossing midnight must be entered as two intervals. Gap across midnight is checked. Default 30 min from profile; zero gap is valid.
- Rule revision is an immutable full weekly slot set for a class, effective from a future date; latest effective revision wins. Empty revision archives the schedule from its effective date. New dates must follow last revision and start no earlier than class start; existing exceptions cannot be orphaned by future revision. Class version increments. No retrospective edits/import; G7 import design must preserve history.
- Recurrence expansion at query time (not persistent generated lessons), date windows <=90 days. Future matching/reservation only through today+89. Schedule write checks conflict over that same horizon; future recurrence outside it is **not** guaranteed. No free result when an active class lacks effective schedule on candidate day (or gap-relevant adjacent day); explicit empty revision means deliberately unscheduled. Existing unconfigured G4 classes require a rule before matching. New rules effective tomorrow or later; today's schedule may remain incomplete.
- Class status from effective-date events with highest classVersion on same day. Paused/ended classes stop regular planned lessons; recorded attendance/absence retained. Explicit makeup remains on calendar until cancelled, including if class subsequently pauses/ends. Resume runs conflict check in the same personal-workspace transaction. Same-day G4 status events have day granularity, not minute granularity.
- Busy one-off: date range one day, matching weekday. Recurring: bounded range up to 90 days plus weekday set. Allow overlap only explicitly; it does not waive bot checks. Started busy records preserve history; archive truncates from tomorrow, future records may be cancelled or edited. No indefinite recurring busy in this RC.
- Attendance: `PLANNED`, `ATTENDED`, `ABSENT_FREE`, `ABSENT_CHARGED`; absent lessons do not block availability. Attendance can be recorded after lesson end; future absence can be reversed to planned after conflict recheck. Each occurrence stable key `classId:date:start`. Free absence can link one explicit makeup (same original key, no extra financial obligation implied); makeup attendance/cancellation tracked. Financial settlement is G6; no calculations in G5. Existing past/charged absence and makeup corrections will need adjustment/lock rules in G6.
- Makeup included in real calendar and manual schedule validation. Matching and reservations use profile `includeMakeupsInMatching=false` by default, return explicit warning. Reservation is not confirmation; G9 must recheck latest actual calendar, including makeup, or present conflict for human resolution. No send/application/assignment side effect.
- Holds reserve all explicit requested sessions atomically with TTL 1–120 min; release/version and automatic expiry evaluated at read time (no worker yet). Expired status is derived, database row retained. Same workspace lock as G4 plus user lock, transaction, idempotency key; not an exactly-once external action guarantee. No partial successful hold. All APIs owner-only personal workspace and RLS.
- `CalendarRule`, `CalendarBusy`, `CalendarException`, `CalendarReservation` physical tables; 18 total. Four forced RLS policies, scoped composite FKs, restricted grants. JSON slot shape is validated in service on both write and read; SQL checks array count, not full slot schema. No public runtime direct SQL access. No event outbox until G10; no external integrations.
- Hard caps on data/response size and max 1000 reported conflict pairs; return validation error rather than silently dropping blocking records. Calendar query is bounded but performance under real high-volume load has not been measured.

## G5 acceptance mapping
| G5 | Output |
|---|---|
| 1–5 | rule model, ISO recurrence, multiple sessions, effective-date history |
| 6–8 | busy single/recurring, finite date range |
| 9–11 | absence, attendance, makeup/exception |
| 12–14 | conflict, gap, free windows and incomplete/horizon guards |
| 15–16 | reservation TTL, release, replay |
| 17–18 | status projection and resume validation, workspace lock |
| 19–20 | 21 routes, Prisma schema + migration |
| 21 | local 79 tests; HTTP/DB suite prepared |
| 22 | runtime gate pending, then G6 |

Next G6 must define price snapshot and obligation key, paid absence, earned vs due, invoice/ledger, makeup accounting, and freeze historical attendance at period closure. G7 handles optional legacy data import; G9 rechecks all requested sessions and actual calendar prior to confirmation; G10 outbox/worker and notifications. Existing legacy VPS/phone unaffected.
