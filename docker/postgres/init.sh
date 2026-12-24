#!/bin/sh
# Creates the limited user the API connects with. It owns nothing and cannot bypass row-level security.
set -e
psql -v ON_ERROR_STOP=1 -v pw="$DB_APP_PASSWORD" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
CREATE ROLE sentinel_app LOGIN PASSWORD :'pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
SQL
