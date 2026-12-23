# G15.4 — Private HTTPS staging and security (0.15.0-rc.2)

## What this stage delivers

A private staging rehearsal on the same loopback API and synthetic PostgreSQL/worker as G15.2. It is suitable for testing the customer surface before G15.5. It does **not** open a public provider webhook or deploy a live website/VPS.

- HTTPS TLS 1.2 or newer, explicit trusted private CA, mandatory mutual TLS (client certificate), certificate validity/loopback SAN checks and matching server key.
- Fixed loopback listener and origin, no reverse-proxy header trust, cross-origin and duplicate sensitive header rejection, no compressed request body.
- Reuse explicit customer API route allowlist; no docs, admin APIs, health endpoints or provider webhooks through the customer surface. Existing application account, access token, workspace membership, RLS and session revocation still apply after TLS.
- Bounded in-flight and rate budgets (12 concurrent handlers, 240 accepted requests per 60s across this staging process, 32 sockets), JSON body <=64 KiB, upstream response <=8 MiB, timeouts, CSP/no-store and HSTS. These controls limit a local staging instance, not a public DDoS defense.
- API/Worker startup requires synthetic test DB and disabled PUSH, GMF, Zalo webhook, external actions, docs in staging mode. Integration rules also refuse Zalo and Push when G154_STAGING is enabled.
- No changes to existing migrations, game/production assets or provider credentials. The base HTTP internal pilot remains available separately.

## Automated test

Run the G15.3/G15.4 suite described in [G15.3](../G15.3/README.md), which exercises TLS with a real API and test DB.

Standalone TLS probe with an isolated mock upstream (does not require Docker):

```powershell
npm run test:g154:tls
```

OpenSSL is required. If needed set the full path via `$env:G154_OPENSSL`. Tests generate temporary CA/server/client keys for both trusted and untrusted CAs; they do not install a CA in system trust or disable certificate verification. Tests verify missing client, untrusted client, wrong server CA, server certificate used as client, invalid origin/host/forwarded headers, restricted paths, body size and successful permitted request.

## Optional interactive local staging rehearsal

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-g15-pilot.ps1 -Staging -WebPort 3443
```

It creates a fresh DB, uses a short-lived private CA in a fresh temporary folder and prints a second-terminal Node probe command. Run that exact command from the project root. Expected: `G15.4 PRIVATE HTTPS PASS`. Unauthenticated browser access should fail the mTLS handshake; that is intentional. The Node probe supplies the private test client certificate without importing any certificate into OS trust. Never send the CA private key, client key, demo password, or DB credentials to anyone; delete the temporary artifacts when done. Ctrl+C stops the pilot and removes its synthetic DB and certificates. For routine visual UI testing, use the existing HTTP pilot (not staging). Do not use test CA/certificates in a real deployment.

For a separately running, isolated staging API, advanced operators can run `npm run staging:web` with `G154_STAGING=true`, `APP_ENV=test`, `HOST=127.0.0.1`, `EXTERNAL_ACTIONS=false`, `PUSH_ENABLED=false`, `ZALO_WEBHOOK_ENABLED=false`, `G15_GMF_AUTHORIZED=false`, `DOCS_ENABLED=false`, `G154_HTTPS_PORT`, `G154_API_PORT`, and absolute `G154_TLS_KEY_FILE`, `G154_TLS_CERT_FILE`, `G154_CLIENT_CA_FILE`. The API must itself be launched with the same staging flags and isolated database. Prefer the integrated launcher; never forward to an arbitrary existing API. The listener does not accept external network interfaces. If testing on a VPS later, keep customer/API/admin/DB private and use a reviewed restricted-access method (e.g. private tunnel), not public port forwarding. The current code is not a public TLS terminator or multi-tenant production PKI.

## G15.5 gate (not implemented or enabled here)

1. Owner confirms official OA/developer app, authorized group/event scope and retention/consent.
2. Obtain a dedicated HTTPS provider-only ingress; verify official webhook handshake, exact signing bytes, timestamp and replay contract with current provider documentation. Never expose the customer or admin proxy to provider callbacks. No assumption about access to arbitrary private groups.
3. Independent security review, secret storage/rotation, production TLS, least privilege and network/firewall review; verify staging backup recovery and operational runbook.
4. Only then implement/enable the narrow authorized inbound path and verify one real allowed event, duplicates, source revocation and emergency stop. Outbound messaging remains disabled unless separately approved.

The current environment has no owner-provided OA/GMF authorization or approved real staging host. Commercial launch, mobile device tests, production billing and independently reviewed deployment remain deferred.
