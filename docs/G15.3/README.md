# G15.3 — System Reliability & Recovery (0.15.0-rc.2)

Scope: synthetic internal pilot; no provider network calls, no external delivery or production approval. All 16 existing migrations remain unchanged.

## Run the full G15.3 + G15.4 rehearsal (Windows)

Stop any previous G15 pilot after saving its evidence. Open PowerShell in the updated repository root (Node 22.13+, Docker Desktop running, OpenSSL installed — Git for Windows usually includes OpenSSL). The wrapper finds OpenSSL on PATH or Git's usual installation path. If needed set `$env:G154_OPENSSL` to the full executable path.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g1534.ps1
```

Use `-SkipInstall` only when locked packages have already been installed. To avoid occupied ports, append `-SourcePort 55492 -TargetPort 55493`. On Linux with Docker Compose v2 and OpenSSL:

```sh
npm ci
npm --prefix apps/api ci
npm --prefix apps/api run generate
npm --prefix apps/api run build
npm run test:g1534
```

The runner creates **two randomly named disposable Docker Compose projects**, binds their databases on loopback only, generates random credentials and an in-memory backup key, uses synthetic fixtures, and deletes both projects and its temporary encrypted archives at exit. No migration or restore targets an existing dev database. Do not remove the safety checks or reuse real credentials. If cleanup fails, use ONLY the generated project name printed by the script to inspect its resources; never run a blanket volume prune. The recovery drill does not save a durable backup of your data.

### Expected acceptance output

| Evidence marker | What it verifies |
|---|---|
| `g153_encrypted_recovery_pass` | Actual pg_dump / encrypted archive / pg_restore, wrong key + tampering rejection, records and 250,000 VND match, revoked credentials, global pause, push quarantine, RLS, restored API readiness, nonempty-target refusal |
| `g153_db_outage_pass` | Actual DB stop/restart, readiness 200→503→200 and liveness 200 |
| `g153_global_stop_pass` | Actual Super-admin HTTP gate, Operator refusal, active shared transaction conflict, pause after claim, two workspaces blocked, persistent pause after API restart, version protection and audit |
| `g153_restart_load_pass` | Simulated abandoned lease + fresh API/WorkerService, 48 distinct manual events, six duplicate retries, concurrency six, 50 completed jobs for one actor and no duplicate notifications |
| `g154_actual_api_pass` | Real HTTPS/mTLS through customer allowlist to actual API, login, isolated workspace, logout/revocation, closed provider/admin endpoints |
| `G15.3/G15.4 REHEARSAL PASS` | All previous markers reached; also check terminal exit status and successful cleanup |

## Restore design and limitations

- The existing operator-only Docker backup helper encrypts the PostgreSQL custom-format archive using AES-256-GCM with authenticated metadata and a randomly generated nonce. Backup keys are independent and must not be included with backups. 64 MiB plaintext archive limit; no plaintext dump file is written. No point-in-time recovery or off-site backup automation in this RC.
- Restore is permitted only from a synthetic `tutor_test` archive into a **new** `tutor-g7-recovery-*` project with no user tables, extra schema, public functions or other connections, and explicit `RESTORE_EMPTY_TEST`. Restore uses a single pg_restore transaction, followed by a separate transactional quarantine. Never start API/Worker between those operations. If either fails, discard the disposable target; do not resume it.
- Quarantine revokes sessions/challenges, closes global worker gate, disables both worker types and retention, clears tutor heartbeat and push credentials, prohibits retransmission of ambiguous sends (SENDING→UNKNOWN; PENDING→SKIPPED). All queued business jobs remain for manual review. Old snapshots may contain expired leases; re-enable only after a reconciliation and explicit approval. This rehearsal does not restore separately provisioned admin role credentials, encryption keys or any real provider configuration.
- RPO/RTO, data retention, disk/volume failures, full backup duration and off-site encrypted restore must be measured in a real deployment. The 48-event workload is a bounded smoke test, not a capacity guarantee.
- On stop-conflict, preserve the existing global gate value; allow an in-flight transaction to drain. Retry with a fresh version and explicit Super-admin confirmation. The worker checks the gate again between claim and process. No real outbound message cancellation is demonstrated.

See [G15.4](../G15.4/README.md) for HTTPS and staging, [verification](VERIFICATION.md) for actual test outcomes, and [G15.2](../G15.2/README.md) for inbound scope. A full production recovery design is not claimed.
