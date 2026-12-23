# G15.6 — Official Zalo Bot Platform / local consent pilot

**RC, not production approval.** This is a new provider separate from G15.5 OA, not personal QR login, not an OA token and not GMF. G15.5 remains installed. This slice is read-only with respect to Zalo; no sendMessage, webhook installation/deletion, contact scraping, attachments, or push. Use a new dedicated test Bot and test data you have permission to use. Do not attach a production Bot or run another consumer for this token: getUpdates is a consuming stream.

## Source reference (official)
- https://docs.zaloplatforms.com/docs/BOT/create_bot
- https://docs.zaloplatforms.com/docs/BOT/apis/getMe
- https://docs.zaloplatforms.com/docs/BOT/apis/getWebhookInfo
- https://docs.zaloplatforms.com/docs/BOT/apis/getUpdates
- https://docs.zaloplatforms.com/docs/BOT/webhook
- https://bot.zapps.me/docs/error-code/
- https://bot.zapps.me/docs/build-bot-interaction-with-group/

Contract: POST getMe/getWebhookInfo/getUpdates at fixed bot-api.zaloplatforms.com origin. Token is in the provider-defined URL path; errors are sanitized and redirects forbidden. getMe account ID and can_join_groups are validated; 408 means no new events. Group participation is Beta and requires owner approval; the provider delivers addressed interactions, not the whole group history. Token never goes into Git, .env, CLI args, dashboard, or audit/log output.

## Installation/update (Windows, from G15.5)
1. Stop only the local BOT ZALO pilot you were running (Ctrl+C). Keep Docker Desktop running. Do not delete your existing data or hard reset Git.
2. Download BOT-ZALO-G156-Bot-Platform.patch into the root of D:\Projects\zalo-auto-tutor-platform.
3. Run:
   ```powershell
   cd D:\Projects\zalo-auto-tutor-platform
   git apply --check --whitespace=nowarn .\BOT-ZALO-G156-Bot-Platform.patch
   if ($LASTEXITCODE -ne 0) { throw 'Patch conflict: stop, preserve local edits' }
   git apply --whitespace=nowarn .\BOT-ZALO-G156-Bot-Platform.patch
   Test-Path .\scripts\start-g156-bot-local.ps1
   ```
   This patch was generated from the saved G15.3/G15.4 RC2 + migration hotfix + G15.5 OA patch, not directly from your live working tree. If check fails, provide only the file paths/errors (no credentials or real messages); do not force apply.
4. Node 22.13+ within major 22, Git, PowerShell, Docker Desktop. Default ports web 3086, PostgreSQL 55480 (loopback).
5. Optional regression: `npm test`.
6. Required DB/test gate:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g156-bot-local.ps1 -TestOnly
   ```
   Expect `G15.6 BOT PLATFORM SYNTHETIC PASS (mocked provider; DB/worker verified)`. If npm ci encounters ENOTEMPTY, close any process/editor using this repo's node_modules and retry. If dependencies are already fully installed and valid, append -SkipInstall (generate/build still run). Do not skip a failed build, migration, or tests.

## Live 1:1 test
Run:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g156-bot-local.ps1 -ConsentTestOnly -SkipInstall
```
Omit -SkipInstall if dependencies not installed. Accept the fresh dedicated test DB, one consenting sender, no preexisting webhook, no other poller. Enter **Bot Token**, not OA token, at the masked prompt. Do not share token or pairing code. The launcher does not modify a webhook; if configured, use a fresh Bot or manage the webhook yourself with approval.

### Webhook preflight hotfix
In the original launcher, PROVIDER_REJECTED immediately after getMe and before the pairing prompt means the webhook status read was rejected. The hotfix adds sanitized method, HTTP status and numeric provider code to startup errors. It does not log the raw response. The provider's documentation says getUpdates will not operate with an active webhook, but does not document the no-webhook error response. A 400/403/404 is **not** proof of absence. Leave the default strict check in place for ordinary runs. Only if you know that the new dedicated test Bot has no webhook and no other active update consumer, you may explicitly opt in:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g156-bot-local.ps1 -ConsentTestOnly -AllowUnverifiedWebhook -SkipInstall
```
The opt-in allows pairing via the provider's normal getUpdates API after an eligible inconclusive 400/403/404 status read. It does not change/delete a webhook or turn a failed check into an OK. Known active webhook, authentication, quota, maintenance, network and unknown schema failures still block. If getUpdates itself rejects the request, pairing stops and reports its method and codes. Do not run another consumer or use a production bot. A live PASS still requires actual received test messages.

1. Expect `G15.6 BOT PROFILE VERIFIED (getMe OK)`. Group capability is printed separately.
2. When a random G156-PAIR-... code is printed, send that exact code in the direct chat of your new test Bot from your consenting Zalo account, within 3 minutes. This establishes one exact chat and sender allowlist. No user ID entry is needed.
3. Expect `G15.6 PAIRING OK`. Then `G15.6 BOT PLATFORM LOCAL READY (profile verified; actual listing delivery pending)`. Open http://127.0.0.1:3086 and sign in with temporary email/password printed locally. Never share those credentials.
4. Send the following NEW synthetic listing to the Bot **after** READY. Do not send the payload to the OA/Manager.

    BH156. Toán 11
    Online
    Yêu cầu: SV nam KN
    Lịch: 2b/tuần 90p/b, T2,4 tối 7h30
    HP: 250k/b
    Phí: 0%

5. Within ~15 seconds under normal connection, refresh Kết nối nguồn tin; look for Zalo Bot Platform (G15.6), Xác minh Bot OK, Tin đã nhận incremented to 1, queue DONE. Worker tick typically runs every 1 second. Check Thông báo and history BH156; status MATCHED/REVIEW/REJECTED depends on the filter and calendar. 250000 per session; ~166666/hour when 90 minutes (engine floors whole VND). Source ZALO_BOT_PLATFORM; pushState NONE; no outgoing message.
6. Send same listing text again. Provider message ID is new, so *two intake jobs are expected*; matching engine should not create a duplicate decision/notification for identical listing in same source. Exact same provider message ID replay is checked in synthetic test (do not force provider replay).
7. Send a new listing BH157. Confirm queue count +1 and history. Optionally use another consenting test account, which was not paired, to send a synthetic greeting; it must not enter queue.
8. In Bot & bộ lọc select Tắt Bot or Dừng Worker, refresh and wait for pause. Send BH158 while disabled; intake should not grow while stopped. Re-enable and send BH159 **after** polling resumes (refresh until ready/CONNECTED/POLLING). A pending in-flight response is checked again against the stop gate and versions; older events are filtered after a detected pause. No guaranteed recovery of events during stop or outage. Global emergency gate and toggling pause/resume during an in-flight request are tested with real DB + mocked provider.
9. If desired, test draft only via Phân tích tin thủ công with the hashed source and sender shown in Bot & bộ lọc. Select compatible listing; choose Tạo nháp phản hồi. This does not send to Zalo.
10. Ctrl+C in launcher: ends worker/polling, removes only the random project DB and volume (all test data lost). If shell terminated forcibly and cleanup did not run, identify exact random tutor-g156-local-* Docker project from compose ls; do not remove other projects. Re-launch requires token and pairing again.

## Separate group Beta test
Only if getMe reports AVAILABLE. In Zalo Bot Creator, invite Bot to a dedicated test group; group leader confirms and members know the test. Exit direct session first. Run:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g156-bot-local.ps1 -ConsentTestOnly -GroupTest -SkipInstall
```
Confirm GROUP-CONSENT. In the group, use Zalo's actual @ mention then the random pairing code on the same line. After READY, send a real @ mention on first line, newline then the synthetic listing above. If the API provides the mention as text on first line, the adapter strips it before parsing. Do not test other people's real/private group content. Only the paired chat and sender are ingested. If unavailable, mark G15.6.6 BLOCKED BY PROVIDER, not PASS. Direct test remains independent. Normal unaddressed group messages are not a supported intake source.

## Error/state guide
| State | Meaning and action |
| --- | --- |
| TOKEN_REJECTED | Verify correct Bot token (not OA). Obtain fresh token locally if necessary. |
| WEBHOOK_ACTIVE | Existing webhook. Do not delete or interrupt it automatically; use dedicated test Bot. |
| GROUP_UNAVAILABLE | getMe says group Beta unavailable. Use private mode. |
| RATE_LIMITED | Automatic bounded backoff (4–60s); check quota/provider. |
| NETWORK_ERROR / PROVIDER_REJECTED / UNKNOWN_SCHEMA | Temporary retry; check network, existing consumers, or documented API changes. Do not print URL/token. |
| BOT_ID_MISMATCH | Provider identity changed; exit, verify correct Bot, re-pair. |
| PAUSED | Check both Bot/Worker, approved source/sender, global gate, heartbeat, subscription. |
| LOCAL_SETUP_FAILED | Inspect build/migration/login prerequisites; no provider data is printed. |
| PAIRING_EXPIRED | Restart, send the new pairing code only after prompt, within 3 minutes. |

## Acceptance and limitations
- G15.6.1 implementation: profile verification, one-time pairing, fixed POST only, disabled by default.
- G15.6.2 implementation: automatic local polling, independent worker heartbeat, bounded backoff, no public server.
- G15.6.3 implementation: distinct provider source, one migration, existing worker/filter/draft/inbox.
- G15.6.4 implementation: DB idempotence, exact provenance, no outbound, job reauthorization, stop version check, single in-flight and memory retry if DB insert fails. A provider update consumed just before process termination may be lost (no documented acknowledgement cursor; no exactly-once promise). Fresh events only, 5-minute window; pilot test data ephemeral. Never treat configured/verified profile as confirmed message delivery.
- G15.6.5 live direct pending operator evidence; G15.6.6 group Beta pending capability + operator evidence. Not a production service; no 24/7 claim, no hidden group monitoring, QR personal login or automatic response.
- Recovery/rollback: Stop launcher. If you need to remove the source patch, first use git apply -R --check on the exact patch, then reverse apply only if clean. Never reverse deployed DB migration; disposable container is removed on exit. Do not reset or overwrite uncommitted user changes.

Detailed tests in tests/g156-bot-platform.test.mjs and apps/api/test/g156-bot-platform.test.cjs.
