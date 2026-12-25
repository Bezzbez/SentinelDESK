#!/bin/sh
# Puts a backup into a new database next to the one in use, and checks it.
# Use: sh deploy/restore.sh backup.dump            only try it: nothing in use is touched
#      sh deploy/restore.sh backup.dump --replace  then use it. The old database is kept, renamed.
# Add --key <id> for a backup from before SECRET_KEY was changed: the name of the key in use then.
set -eu
file=${1:?Give the backup file}
mode=
key=
shift
while [ $# -gt 0 ]; do
  case $1 in
    --replace) mode=$1 ;;
    --key)
      key=${2:?Give the name of the key, as "keys-status.ts" shows it}
      shift
      ;;
    *)
      echo "Unknown option $1"
      exit 1
      ;;
  esac
  shift
done
[ -s "$file" ] || { echo "There is no backup at $file"; exit 1; }
file=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
cd "$(dirname "$0")"
sql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -qAt -U sentinel_owner -d "$1" -c "$2"; }

# The address is changed inside the container, so that no password is typed here.
on_restored() {
  docker compose run --rm -T --no-deps --entrypoint sh admin -c \
    'DATABASE_URL="${DATABASE_URL%/*}/sentineldesk_restored" node --import tsx "$@"' sh "$@"
}

docker compose up -d --wait db
sql postgres 'DROP DATABASE IF EXISTS sentineldesk_restored WITH (FORCE)'
sql postgres 'CREATE DATABASE sentineldesk_restored'
docker compose exec -T db pg_restore -U sentinel_owner --exit-on-error --single-transaction \
  -d sentineldesk_restored < "$file"
# A backup from before an update gets the changes that the update made to the tables.
docker compose run --rm -T --no-deps --entrypoint sh migrate -c \
  'DATABASE_OWNER_URL="${DATABASE_OWNER_URL%/*}/sentineldesk_restored" "$@"' sh node_modules/.bin/prisma migrate deploy
echo "Restored. Checking the audit trail:"
on_restored src/cli/audit-verify.ts ${key:+--key "$key"}
sql sentineldesk_restored "select 'Accounts: ' || (select count(*) from \"user\")
  || ', organizations: ' || (select count(*) from organization)
  || ', findings: ' || (select count(*) from finding)
  || ', newest event: ' || coalesce((select max(at)::text from audit_event), 'none')"

if [ "$mode" != --replace ]; then
  sql postgres 'DROP DATABASE sentineldesk_restored WITH (FORCE)'
  echo "The backup works. Nothing in use was changed."
  exit 0
fi
# The API refuses to start on a trail that ends with a replaced key.
[ -z "$key" ] || on_restored src/cli/keys-take-over.ts --from "$key"
old="sentineldesk_before_$(date -u +%Y%m%d%H%M%S)"
docker compose stop web api
sql postgres "ALTER DATABASE sentineldesk RENAME TO $old"
sql postgres 'ALTER DATABASE sentineldesk_restored RENAME TO sentineldesk'
docker compose up -d --wait
[ -z "$key" ] || echo "Now run: docker compose run --rm admin src/cli/keys-renew.ts"
echo "The backup is in use now. The database from before is kept as $old."
