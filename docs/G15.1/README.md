# G15.1 Connection Pilot

Additive tools only; no installer, no database changes, no changes to the existing Raveno/Flow FE, no dependency changes. Node 22.13+ (22.x) and Windows PowerShell. Keep the old VPS bot isolated. This pilot is NOT a personal Zalo QR connector.

## Synthetic test first
From project root, run `node --test tests/g15-connection.test.mjs`. With Docker Desktop and the audited API lockfile, run in a CHILD PowerShell process: `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g151.ps1`. The script builds existing Backend and creates its own synthetic DB project on 55478; it never migrates the user's DB. It exercises actual API login, manual submission and dedup, worker tick, signed synthetic GMF event and rejection of invalid signature. No provider connection. This script was syntax reviewed but not run in the packaging environment (Docker, PostgreSQL, PowerShell unavailable).

## Local status
Use an already configured local API and existing verified Zalo Auto Tutor account, not a Zalo password. Start API using `npm --prefix apps/api start` only after its own DB configuration and migrations have been validated. Start `npm --prefix apps/api run worker:start` in a separate terminal only with an authorized matching WORKER_OWNER_ID and WORKER_WORKSPACE_ID in the local private environment, and after setting the desired Bot/Worker switches in the Web. Keep external actions disabled. This tool does not change switches, config, provider keys or subscriptions. If using the disposable G14C2 demo, its API port is random; that demo is not the normal running API and it does not start a Worker. Use the synthetic suite instead for that case.

`powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g15-connection.ps1 -ApiPort 3000`

Password entered with Read-Host -AsSecureString, passed via UTF-8 stdin to a child Node process, never placed on command line or saved by this tool. Password necessarily exists in process memory briefly. A short separate app session is created and logout attempted in finally; if not confirmed, use session revocation in the app. Do not share credentials or raw job data. Reports are redacted counts only. Only 127.0.0.1 direct API supported, never public HTTP, no redirects. If multiple Personal Owner workspaces, pass `-WorkspaceId` locally. `manualReady` is advisory snapshot, not a health guarantee. History sampled from up to 100 rows ordered by UUID, not a recent-first scan; no GMF rows in sample does not prove no receipt. GMF row means backend previously processed an event of that source (possibly synthetic), not verified live provider delivery. Push enrollment is for the diagnostic login session only, not proof of enrollment in another app session.

## Authorized manual event, optional
Use only a synthetic event or content you are permitted to process. Use `docs/G15.1/manual-example.json` as a template; save your own copy outside the project. Adjust group and sender to match existing allowlists. Preserve eventId for a retry of exactly the same content. To submit ONE event after explicit confirmation:
`powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\g15-connection.ps1 -ApiPort 3000 -ManualFile C:\path\to\authorized-event.json`

No batch, no automatic retry or scraping, no outbound Zalo messages. Server rechecks permissions, subscription, allowlists, global stop, duplicate event ID. May generate internal notification or existing configured Push; disable Push in the test environment if not desired. Queue acceptance is not a matching result. Inspect worker history/inbox; use existing Web for changing settings. Do not paste private messages into this chat.

## Official GMF limitations
Existing G10.2 mapping is one server-configured personal workspace plus approved GMF group IDs; it does NOT read personal groups or list memberships. Official documentation: https://oa.zalo.me/home/documents/vie/guides/quan-ly-nhom-gmf_1954166378348758227 and https://developers.zalo.me/docs . A real OA pilot requires app/OA authorization, permitted group, official webhook registration, HTTPS ingress restricted to webhook path, actual handshake and delivery test. Do not expose dev API or turn on credentials until deployment security review. No QR automation, no extraction of Zalo tokens/cookies, no claims of live connection. G15.2 needs an authorized event source; until then the manual bridge is the usable fallback.

## Integrated G15 RC note
The actual `g15-connection-db.mjs` synthetic smoke has now passed on PostgreSQL 16.16, as recorded in [G15 verification](../G15/VERIFICATION.md). The Windows wrapper itself is still pending a Windows/Docker run. Use [G15 internal pilot](../G15/README.md) for the supported demo launcher and [G15.2](../G15.2/README.md) for the new Web connection status and separate authorization interlock.
