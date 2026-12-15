#!/bin/bash
set -euo pipefail
# psql variable quoting handles special characters; URL examples require alphanumeric passwords.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_pw TUTOR_APP_PASSWORD
SELECT format('CREATE ROLE tutor_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD %L', :'app_pw') \gexec
ALTER ROLE tutor_app SET statement_timeout = '2s';
ALTER ROLE tutor_app SET idle_in_transaction_session_timeout = '6s';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SQL
