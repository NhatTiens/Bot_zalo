# G15 internal pilot — evidence recorded 2026-12-16

Base commit: `9a34f8e114454e1737f249f71c0c2882ef3a9324`. RC version `0.15.0-rc.1`.

Actual local environment: Node 22.24.0 for Node regression, API and PostgreSQL; actual PostgreSQL 16.16 temporary clusters on loopback using unique synthetic credentials; Chromium 131 headless with Playwright for the browser smoke. Temporary database and browser tools were not bundled into source. No customer database, provider account, VPS, real payment, real credentials or real user messages were accessed.

| Check | Result |
|---|---|
| Root `npm ci` and full `npm test` | 422 PASS / 422, 0 FAIL (prior audit 411/418; all 7 failed historical fixture cases restored; 4 new checks) |
| Frozen G13B.2 and G14A installer fixtures | 14/14 PASS; original base/anchor/payload digests remain pinned, no installer overwrite guard removed |
| API typecheck, build, schema validation | PASS |
| API dependency audit (`--audit-level=high`) | 0 advisories in returned npm audit report; not a penetration test |
| Fresh migrations, then migrate again | 16 applied; second execution no pending migrations |
| All API HTTP/PostgreSQL integration tests | 15/15 PASS, 0 FAIL |
| Admin HTTP/PostgreSQL integration | 4/4 PASS, G13, G13B, G13B.2, G14B.2 |
| G15.1 real API/manual/worker/signed synthetic webhook | PASS |
| G15 actual Web proxy/API/automatic worker/PostgreSQL demo smoke | PASS |
| Chromium Web | PASS: desktop & 390px layout, login, status, cancellation/confirmation, replay, draft, inbox read, stop, no webhook request |
| PostgreSQL outage | readiness 200 -> 503 -> 200; liveness 200 during outage |
| YAML and Bash syntax, Git diff whitespace | checked; PASS (does not prove remote CI workflow success) |

## Bounded synthetic load (one measured run)
- Concurrent replay: 12 requests for one event, one unique enqueue, 11 duplicates, 119 ms observed burst elapsed.
- Distinct-event smoke: 24 events, concurrency 6, p95 HTTP enqueue latency 100 ms, enqueue + drain 1511 ms, drain 1116 ms. All 24 drained; no new duplicate. The dataset is synthetic, local and small; these numbers are not production SLOs or evidence of VPS performance.

## Not yet verified
- Docker/PowerShell launcher and encrypted logical backup/restore: tools unavailable locally. Linux CI recovery job and Windows runbook provided. No claim of encrypted recovery acceptance yet.
- Remote CI/CD, container build, Flutter analyzer/build and device E2E: not executed here.
- OA/GMF authorization, live provider handshake and group delivery: explicitly deferred (owner chose internal pilot). Provider flags stay false; signed synthetic tests do not prove real provider compatibility.
- Production capacity/load target, independent security review, customer-data beta, payment, TLS, store release: not part of accepted pilot; G16 requires separate approval.

## Windows checkout hotfix
The owner's Windows log after applying the original G15 patch showed 410/422 passing, with 12 fixture failures in G13B2/G14A. Both actual mismatched hashes were reproduced exactly by converting the corresponding frozen LF files to CRLF. The hotfix preserves every pinned digest and historical payload checksum, canonicalizes only CRLF before hashing the frozen text baselines, pins LF for these fixture paths in Git, and adds a Windows runner to offline CI. Re-ran all 422 tests under Node 22 with all frozen baselines deliberately converted to CRLF: 422 PASS, 0 FAIL. The actual Windows retry remains for the owner.

## G15.3 / G15.4 follow-up
Owner subsequently reported all eight Windows Internal Pilot steps PASS. See [RC.2 reliability and private staging verification](../G15.3/VERIFICATION.md); the full Docker encrypted restore and external gates still require separate evidence.
