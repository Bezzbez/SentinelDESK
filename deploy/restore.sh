#!/bin/sh
# Puts a backup into a new database next to the one in use, and checks it.
# Use: sh deploy/restore.sh backup.dump            only try it: nothing in use is touched
#      sh deploy/restore.sh backup.dump --replace  then use it. The old database is kept, renamed.
set -eu
file=${1:?Give the backup file}
mode=${2:-}
[ -s "$file" ] || { echo "There is no backup at $file"; exit 1; }
[ -z "$mode" ] || [ "$mode" = --replace ] || { echo "Unknown option $mode"; exit 1; }
file=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
cd "$(dirname "$0")"
sql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -qAt -U sentinel_owner -d "$1" -c "$2"; }

docker compose up -d --wait db
sql postgres 'DROP DATABASE IF EXISTS sentineldesk_restored WITH (FORCE)'
sql postgres 'CREATE DATABASE sentineldesk_restored'
docker compose exec -T db pg_restore -U sentinel_owner --exit-on-error --single-transaction \
  -d sentineldesk_restored < "$file"
echo "Restored. Checking the audit trail:"
# The address is changed inside the container, so that no password is typed here.
docker compose run --rm -T --no-deps --entrypoint sh admin -c \
  'DATABASE_URL="${DATABASE_URL%/*}/sentineldesk_restored" node --import tsx src/cli/audit-verify.ts'
sql sentineldesk_restored "select 'Accounts: ' || (select count(*) from \"user\")
  || ', organizations: ' || (select count(*) from organization)
  || ', findings: ' || (select count(*) from finding)
  || ', newest event: ' || coalesce((select max(at)::text from audit_event), 'none')"

if [ "$mode" != --replace ]; then
  sql postgres 'DROP DATABASE sentineldesk_restored WITH (FORCE)'
  echo "The backup works. Nothing in use was changed."
  exit 0
fi
old="sentineldesk_before_$(date -u +%Y%m%d%H%M%S)"
docker compose stop web api
sql postgres "ALTER DATABASE sentineldesk RENAME TO $old"
sql postgres 'ALTER DATABASE sentineldesk_restored RENAME TO sentineldesk'
docker compose up -d --wait
echo "The backup is in use now. The database from before is kept as $old."
