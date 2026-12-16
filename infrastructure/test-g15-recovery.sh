#!/usr/bin/env bash
# G15 encrypted logical backup/restore on two disposable Docker projects. Never points to existing app DBs.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v docker >/dev/null
suffix=$(node -e 'console.log(require("crypto").randomBytes(6).toString("hex"))')
source_project="tutor-g15-test-$suffix"; target_project="tutor-g7-recovery-$suffix"
archive_dir=$(mktemp -d); archive="$archive_dir/synthetic.zatbak"
export POSTGRES_PASSWORD=$(node -e 'console.log(require("crypto").randomBytes(16).toString("hex"))')
export TUTOR_APP_PASSWORD=$(node -e 'console.log(require("crypto").randomBytes(16).toString("hex"))')
export BACKUP_KEY=$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')
export DB_NAME=tutor_test APP_ENV=test EXTERNAL_ACTIONS=false PUSH_ENABLED=false ZALO_WEBHOOK_ENABLED=false
source_port=${G15_RECOVERY_SOURCE_PORT:-55480}; target_port=${G15_RECOVERY_TARGET_PORT:-55481}
[[ "$source_port" =~ ^[0-9]{4,5}$ && "$target_port" =~ ^[0-9]{4,5}$ && "$source_port" != "$target_port" ]]
source_compose(){ DB_PORT="$source_port" docker compose -p "$source_project" --env-file infrastructure/.env.example "$@"; }
target_compose(){ DB_PORT="$target_port" docker compose -p "$target_project" --env-file infrastructure/.env.example "$@"; }
cleanup(){ target_compose down -v >/dev/null 2>&1 || true; source_compose down -v >/dev/null 2>&1 || true; rm -f "$archive"; rmdir "$archive_dir"; }
trap cleanup EXIT
export DATABASE_URL="postgresql://tutor_app:$TUTOR_APP_PASSWORD@127.0.0.1:$source_port/tutor_test"
export MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$POSTGRES_PASSWORD@127.0.0.1:$source_port/tutor_test"
source_compose up -d --wait db
npm --prefix apps/api run migrate
src=$(source_compose ps -q db)
docker exec -i "$src" psql -X -v ON_ERROR_STOP=1 -U tutor_migrator -d tutor_test < scripts/recovery-fixture.sql
node scripts/db-backup.mjs backup "$src" "$archive"
node scripts/db-backup.mjs verify - "$archive"
target_compose up -d --wait db
dst=$(target_compose ps -q db)
node scripts/db-backup.mjs restore "$dst" "$archive" RESTORE_EMPTY_TEST
sql(){ docker exec "$1" psql -X -v ON_ERROR_STOP=1 -U tutor_migrator -d tutor_test -Atq -c "$2"; }
check="SELECT (SELECT count(*) FROM students)||'|'||(SELECT count(*) FROM classes)||'|'||(SELECT coalesce(sum(amount_vnd),0) FROM finance_entries)"
[[ "$(sql "$src" "$check")" == '1|1|250000' && "$(sql "$dst" "$check")" == '1|1|250000' ]]
safe="SELECT (SELECT count(*) FROM sessions WHERE revoked_at IS NULL)||'|'||(SELECT count(*) FROM auth_challenges WHERE consumed_at IS NULL)"
[[ "$(sql "$dst" "$safe")" == '0|0' ]]
[[ "$(sql "$dst" 'SET ROLE tutor_app; SELECT count(*) FROM students;')" == '0' ]]
if node scripts/db-backup.mjs restore "$dst" "$archive" RESTORE_EMPTY_TEST; then echo 'Nonempty restore was not refused'; exit 1; fi
echo 'G15 encrypted logical recovery PASS (synthetic rows, VND totals, revoked credentials, RLS, nonempty refusal).'
