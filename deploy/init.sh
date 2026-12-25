#!/bin/sh
# Creates deploy/.env with random secrets. Never overwrites one.
# Use: sh deploy/init.sh desk.example.com
set -eu
cd "$(dirname "$0")"
domain=${1:?Give the domain name, for example: sh deploy/init.sh desk.example.com}
if [ -e .env ]; then
  echo "deploy/.env already exists. Nothing changed."
  exit 0
fi
umask 077
cat > .env <<EOF
DOMAIN=$domain
WEB_ORIGIN=https://$domain

# Never change these two after the first start: the database keeps the first ones.
DB_OWNER_PASSWORD=$(openssl rand -hex 24)
DB_APP_PASSWORD=$(openssl rand -hex 24)

# Keep a copy in a password manager, apart from the backups. Without it, nobody can sign in after a
# restore and the audit trail cannot be checked.
SECRET_KEY=$(openssl rand -base64 32)
# Keys that SECRET_KEY replaced, newest first, with commas between them. Before you change the key,
# read "Change the key" in docs/deployment.md.
OLD_SECRET_KEYS=

# The mail server, with its user and password: smtps://user:password@smtp.example.com:465
SMTP_URL=
MAIL_FROM=
EOF
echo "Created deploy/.env. Fill in SMTP_URL and MAIL_FROM, and copy SECRET_KEY to a safe place."
if command -v timedatectl > /dev/null && [ "$(timedatectl show -p NTPSynchronized --value)" != yes ]; then
  echo "Warning: the clock of this server is not synchronized. Codes from authenticator apps will be refused."
  echo "Turn it on with: sudo timedatectl set-ntp true"
fi
