# G15.5 — Zalo OA 1–1, live local pilot

**Scope approved by operator:** one dedicated consenting test user interacting with an existing Zalo Official Account and Developer App; Windows local. No group-reading, no personal-session login, no live send, no public endpoint. This patch implements the source and local read path; live acceptance still requires the owner to run the tests with real OA permissions and token.

## 1. Install on the existing RC2 + G15.3/G15.4 migration hotfix

Save the patch into Downloads, stop currently running BOT ZALO demo and open PowerShell in the existing repository:

```powershell
cd D:\Projects\zalo-auto-tutor-platform
git status --short
git apply --check "$HOME\Downloads\BOT-ZALO-G155-OA-Direct.patch"
git apply "$HOME\Downloads\BOT-ZALO-G155-OA-Direct.patch"
```

If check fails, **do not force or reset your work**. Check that the existing G15.3/G15.4 RC2 and migration hotfix were applied. The new migration expands the existing worker source-kind constraint; no prior migration files are modified. Some historical suite guards now accept the 17-migration baseline.

## 2. Synthetic acceptance before credentials

Docker Desktop must be running; Node 22.13+ (use Node 22.x for API), npm available. Run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g155-oa-local.ps1 -TestOnly
```

It builds Prisma/API, migrates a random isolated Docker DB, runs pure tests plus actual local Nest API/DB/worker tests with mocked Zalo transport and deletes the test volume in finally. No real provider call. Expected: `G15.5 OA DIRECT SYNTHETIC PASS (no live provider)`. Do not proceed if it fails. This patch was verified by Node 24 offline tests only in the build environment; TypeScript build, Windows launcher, SQL migration and real DB tests must be verified on your machine.

## 3. Prepare Zalo

- Open https://developers.zalo.me, select your existing App. Make sure the OA has authorized it and obtain the OA Access Token for that **same OA** using the official authorization/explorer flow. Do not confuse OA Access Token, App Secret, OA webhook secret, Bot Token.
- Required for local polling: **Quyền quản lý thông tin OA** (getoa), **Quyền quản lý tin nhắn người dùng** (conversation). Optional **Quyền quản lý thông tin người dùng** for tag-based ID lookup. GMF rights are independent, not required for this mode.
- Use a **new dedicated consenting test user**. It may send a harmless test greeting first so that it appears in OA Manager.
- If you know its OA-scoped decimal UID, copy it into the launcher. Do not use phone number, app-scoped UID, name or personal Zalo session. If not: in https://oa.zalo.me, find only that test conversation/user, assign a unique test label `G155-TEST-TUTOR` (or another unique `G155-TEST-...` label, exactly one user). Enter `TAG:G155-TEST-TUTOR` instead of UID in the launcher. The API queries only that exact label and refuses anything other than one result; it never prints the UID.
- Keep token/secret/UID private; paste only into your own trusted machine, don't share screenshots with credentials. Do not enable Dev webhook, upload secrets or open public ports yet.

## 4. Run the isolated real LOCAL_POLL mode

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g155-oa-local.ps1 -ConsentTestOnly
```

The launcher asks, in order, for Developer App ID, OA ID, test OA user ID (or exact test tag), then **OA Access Token** after installing/building/creating a fresh Docker DB. The token is entered using SecureString and exists temporarily in process environment/memory, never in the command line/repo/.env. Use a trusted PC. It is removed before Docker cleanup. If token expires, close and restart the pilot with a new authorized token; no automatic refresh yet. If you used the tag, the launcher verifies OA profile and uniquely tagged user from Zalo first. No personal conversation export.

Expected screen: `G15.5 OA DIRECT LOCAL READY (configured only; provider not yet verified)`, URL http://127.0.0.1:3085 and temporary login. The DB and account are disposable, not your normal workspace. No VPS, public tunnel or HTTPS callback necessary for this local read path. Do not share temporary password.

## 5. Real acceptance

1. Open the local URL and sign in with printed temporary email/password.
2. Open **Kết nối nguồn tin**; OA 1–1 configured, one approved sender, Heartbeat true, stop false. Initial OA source count 0. This does not yet prove message delivery.
3. From only the designated Zalo test user, send a NEW synthetic class listing to the OA after the launcher says READY. Example:

```text
BH155. Toán 11
Online
Yêu cầu: SV nam KN
Lịch: 2b/tuần 90p/b, T2,4 tối 7h30
HP: 250k/b
Phí: 0%
```

4. Immediately click **Nhận tin OA** and confirm. The API calls getoa, checks OA ID, reads the ten latest messages in the single approved conversation, filters inbound human-to-OA text sent after test start and within five minutes, then enqueues only valid new events. No user ID supplied from browser. Result: `Xác minh OA: OK · Tin mới: 1 · Tin trùng: 0` (or count of eligible synthetic messages).
5. Refresh after a few seconds: OA 1–1 count increments, job DONE, details sourceKind `ZALO_OA_DIRECT`. Check history matching/result; MATCHED depends on filters/calendar, REVIEW/REJECTED also valid parser decisions. Nothing is sent to OA.
6. After at least ten seconds, press again with no new message: new=0, duplicate=1 for the same still-fresh test input; queue count stays the same.
7. Turn off Bot/Worker via Bot & bộ lọc, refresh connection; OA polling must be unavailable/blocked; global Emergency Stop is also checked on backend before any poll and before enqueue/process. Turn back on only when authorized.
8. Ctrl+C to stop. Random test Docker DB volume is deleted; only the test data is removed from local pilot, no Zalo messages deleted. If interrupted during cleanup, inspect that specific random project with Docker Desktop. Never run a general volume prune.

If no eligible message, send a fresh new test listing, then click again (at least 10s between polls). Do not treat count 0, expired token or provider error as a PASS. If failed, send only error code, safe status and cropped counts; no chat, UIDs, access token or credentials.
- `OA_API_REJECTED`: check token and authorized permissions (provider's raw message intentionally redacted).
- `OA_ID_MISMATCH_OR_UNKNOWN`: confirm correct OA and token, avoid imprecise JSON number IDs.
- `OA_TEST_TAG_NOT_UNIQUE`: unique tag must resolve to exactly one consenting test account.
- `WORKER_STOPPED` / `SOURCE_NOT_ALLOWED`: verify worker, Bot config, allowed UID, subscription, global stop.

## Design and limitations

Source kind ZALO_OA_DIRECT is distinct from ZALO_GMF and MANUAL_IMPORT. Stable SHA256 dedup key uses OA ID + message ID in both OA pathways. Existing tenant locks, queue limit, subscription, worker lease and source revocation checks remain active. Local read is explicit, not continuous polling; it fetches up to ten recent messages of only the dedicated UID, without pagination. Only newly sent text is processed; no general historical import, file fetch, link fetch, reply or push. The matching engine expects class listing content. Token is not persisted. Local database is disposable; retention/withdrawal on live customer data remains a release gate.

A separate signed direct webhook receiver is prepared at `POST /api/v1/integrations/zalo/oa/webhook` with raw-body SHA256 verification, app and OA checks, freshness, consented UID and distinct source. It is disabled in LOCAL_POLL, not exposed through customer proxy, mutually exclusive with polling, disabled in G15.4 private staging. The signed raw contract has only synthetic test coverage; real registration/handshake/retry behavior and dedicated HTTPS provider-only ingress still need review. Never forward the main app API, customer web, admin, or DB to the Internet. Strict 5-minute webhook freshness can reject delayed provider retries, so real delivery behavior must be validated before release. No automatic sending is implemented.

## Official sources, checked 17 Dec 2026

- OA profile: https://docs.zaloplatforms.com/docs/OA/quan-ly/quan-ly-thong-tin-oa/lay-thong-tin-zalo-official-account
- Conversation: https://docs.zaloplatforms.com/docs/OA/tin-nhan/quan-ly-tin-nhan/lay-thong-tin-tin-nhan-trong-mot-hoi-thoai
- User lookup: https://docs.zaloplatforms.com/docs/OA/quan-ly/quan-ly-thong-tin-nguoi-dung/truy-xuat-danh-sach-nguoi-dung
- Official developer user_send_text event: https://stc-developers.zdn.vn/docs/v2/official-account/webhook/tin-nhan/su-kien-nguoi-dung-gui-tin-nhan
