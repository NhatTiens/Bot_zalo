# G10.1–G10.3 combined candidate (G10 0.11.0 + Phase A3 baseline)

**Not production-ready.** Security candidate requires registry audit 0 and complete runtime suite. Do not overwrite Phase A's working lockfile with a prebuilt stale lock. The package contains a staged updater rather than a full project replacement. Stop dev API/Worker before applying. No database migration is applied to the existing dev database by the updater; isolated PostgreSQL test only. Make a separate encrypted backup of dev data before applying migration to your real dev DB.

## G10.1 Phase B
- Upgrade `prisma`, `@prisma/client`, `@prisma/adapter-pg` to 7.10.1, `pg` 8.22.0; scoped override `@prisma/config.effect` 3.22.1. Keep NestJS Phase A pins. Prisma 7.10.1 addresses deepmerge-ts advisory in release notes but its effect pin has an open advisory; override is an explicit compatibility candidate, not a verified upstream fix.
- Keep deprecated `prisma-client-js` generator as short-term CJS compatibility choice; use PrismaPg driver adapter and explicit pool bounds. CLI config moves datasource URL out of schema. Admin test clients are limited to synthetic tutor_test migrator connection. Preserve all nine previous migrations byte-for-byte.
- New Docker runtime/migrator targets; not built in author environment.
- npm resolver isolated outside the source tree, copies current lock, checks no local/linked deps, requires real `npm audit` all and runtime to report 0; then runs all 170 old + 12 new local tests and 11 HTTP/PG suites in synthetic DB. Update applied only with `--apply` and all gates passed. No false zero-audit claim.

## G10.2 authorized Zalo GMF (inbound only)
- Official GMF text webhook `POST /api/v1/integrations/zalo/webhook`, disabled by default. Verify exact raw UTF-8 body SHA256(appId + data + timestamp + OA secret), timing-safe compare, 5-minute freshness, bound app/OA/group and one fixed Personal Workspace mapping from server configuration. No event-controlled workspace; reject non-allowed source; ignored nontext/outgoing; no media downloads. Provider event dedup by OA + group + message id. The manual ingress API cannot spoof provider type. Zalo allowlist must also be configured in G9 Bot config; sender allowlist remains in force. Worker must have same Zalo config and rejects queued events when revoked.
- Only supported if OA/app is granted relevant GMF permissions and authorized to receive the group events. This does not connect a personal Zalo account via QR or read arbitrary third-party personal groups. No historical fetch, automatic Zalo messages, private messages, or credential harvesting. Keep your previous bot isolated. Webhook live handshake/delivery format must be verified with actual developer console before pilot.

## G10.3 Android/iOS Push
- `GET /api/v1/integrations/status`, `PUT /api/v1/integrations/push/device` {token,platform:'ANDROID'|'IOS',consent:true}, `DELETE /api/v1/integrations/push/device`. Authenticated Personal Workspace owner only. One device per Workspace pilot; registration replaces prior token. Unique token hash prevents simultaneous use across workspaces; AES-GCM ciphertext, session family binding, secrets omitted from G7 export and API responses. No notifications for revoked/expired session families. Revoke device before switching accounts. Backend stores push states on jobs, checks new MATCHED/REVIEW events, unread and current enrolled device, no historical replay. FCM HTTP v1 uses service account OAuth JWT, fixed Google hosts, bounded requests, no redirects. Generic notifications contain no class/contacts/workspace; FCM forwards Apple messages via APNs. No direct APNs provider alternative. `ACCEPTED` means provider accepted, not confirmed device delivery. One send attempt per job; ambiguous response stays UNKNOWN to avoid duplicate; no retry; internal inbox retained. A stop or revoke cannot cancel network requests already sent. Push expiry 5 minutes, old pending skipped. Existing queue cap remains 1000 per workspace; no fleet scheduler.
- Mobile opt-in panel is in `extras/g103-mobile/` and needs FlutterFire configuration; not installed automatically to avoid changing G8. Panel handles token refresh only while mounted; G11 will complete app-wide lifecycle, multiple-device enrollment, deep links and richer inbox. Native Android/iOS tests and live FCM delivery not performed here.

## Local configuration after candidate acceptance
Do not send secrets here. Store private credentials outside repo in restricted directories. For local development API and worker process, set env vars below in your own `apps/api/.env` (not copied into staged test). Keep `EXTERNAL_ACTIONS=false` (no Zalo send); separate opt-in flags control receiving/push only. Do not expose the development API to the Internet: external webhook requires an audited HTTPS reverse proxy exposing only the webhook path and bounded requests; no dev mail/docs/other API exposure. Mobile API needs separately protected HTTPS access. Until full audit, live integrations must remain off.
```
ZALO_WEBHOOK_ENABLED=false
ZALO_APP_ID=
ZALO_OA_ID=
ZALO_OA_SECRET=
ZALO_ALLOWED_GROUPS=
ZALO_OWNER_ID=
ZALO_WORKSPACE_ID=
PUSH_ENABLED=false
PUSH_TOKEN_KEY=
FCM_SERVICE_ACCOUNT_FILE=
WORKER_OWNER_ID=
WORKER_WORKSPACE_ID=
```
Generate distinct 32-byte key locally: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Do not use your guardian key. `FCM_SERVICE_ACCOUNT_FILE` must be an absolute path to a restricted Google service account credential JSON (minimum necessary FCM permission). API and Worker require the same push key. Worker reads file once on startup. Use `npm --prefix apps/api start` / `npm --prefix apps/api run worker:start` after migration and build. For Docker, default compose leaves integration flags off; explicit private mounts and env for pilot not provided automatically. `APP_ENV=test` never sends live push. No production mode enabled.

## Sources
- Prisma v7 upgrade: https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7
- Prisma 7.10.1 release: https://github.com/prisma/orm/releases/tag/7.10.1
- Effect issue: https://github.com/prisma/orm/issues/31125
- GMF spec: https://stc-developers.zdn.vn/docs/v2/official-account/webhook/nhom-chat-gmf/message_webhook
- FCM HTTP v1: https://firebase.google.com/docs/cloud-messaging/send/v1-api
- OAuth: https://developers.google.com/identity/protocols/oauth2/service-account
- Flutter: https://firebase.google.com/docs/cloud-messaging/flutter/get-started
