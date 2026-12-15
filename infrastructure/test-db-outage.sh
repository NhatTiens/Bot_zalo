#!/bin/bash
# CI/local test with throwaway tutor_test database, never run against production.
set -euo pipefail
[[ "${DB_NAME:-}" == tutor_test && "${APP_ENV:-}" == test ]] || { echo 'Test database required'; exit 1; }
PORT=3900 HOST=127.0.0.1 node apps/api/dist/main.js > /tmp/g2-outage-$$.log 2>&1 &
pid=$!
cleanup(){ kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; docker compose start db >/dev/null 2>&1 || true; rm -f /tmp/g2-outage-$$.log; }
trap cleanup EXIT
for _ in $(seq 1 30); do
 if curl -fsS http://127.0.0.1:3900/health/ready >/dev/null 2>&1; then break; fi
 sleep 1
done
curl -fsS http://127.0.0.1:3900/health/ready >/dev/null
docker compose stop db
[[ "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 8 http://127.0.0.1:3900/health/ready)" == 503 ]]
curl -fsS http://127.0.0.1:3900/health/live >/dev/null
docker compose up -d --wait db
for _ in $(seq 1 30); do
 if curl -fsS http://127.0.0.1:3900/health/ready >/dev/null 2>&1; then break; fi
 sleep 1
done
curl -fsS http://127.0.0.1:3900/health/ready >/dev/null
echo 'Real database outage/recovery test passed'
