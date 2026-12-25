#!/bin/sh
# Writes one backup of the whole database and keeps the newest ones.
# Use: sh deploy/backup.sh /path/to/backups [how many to keep, 14 when left out]
set -eu
umask 077
folder=${1:?Give the folder for the backups}
keep=${2:-14}
mkdir -p "$folder"
folder=$(cd "$folder" && pwd)
cd "$(dirname "$0")"

file="$folder/sentineldesk-$(date -u +%Y%m%dT%H%M%SZ).dump"
# Under another name until it is whole, so that a broken one is never taken for a backup.
trap 'rm -f "$file.part"' EXIT
docker compose exec -T db pg_dump -U sentinel_owner --format=custom sentineldesk > "$file.part"
docker compose exec -T db pg_restore --list < "$file.part" | grep -q 'TABLE DATA public audit_event'
mv "$file.part" "$file"

# Newest first: everything after the first ones goes. Only files that this script made.
ls -1 "$folder" | grep -E '^sentineldesk-[0-9]{8}T[0-9]{6}Z\.dump$' | sort -r | tail -n "+$((keep + 1))" |
  while read -r old; do rm -f "$folder/$old"; done
echo "Saved $file"
