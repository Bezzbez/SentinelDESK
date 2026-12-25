# Running SentinelDesk on a server

For one Linux server with Docker. The project owner still chooses where it runs (Q4). Nothing here depends on a particular provider.

## What runs
| Part | Listens on | Notes |
|---|---|---|
| Caddy | ports 80 and 443 | The only part that can be reached from outside. Gets and renews the HTTPS certificate |
| Web app | 127.0.0.1:3000 | |
| API | 127.0.0.1:4000 | |
| PostgreSQL | 127.0.0.1:5432 | `DB_PORT` in `deploy/.env` changes it |

They use the server's own network, so nothing between them crosses a network. The containers have a read-only disk and no extra rights. The images hold no tests, sample data or package manager.

## You need
- A Linux server with 2 GB of memory, Docker with Compose, `git` and `openssl`. Its clock must be synchronized (`timedatectl`), or codes from authenticator apps are refused.
- A domain name that points to the server and is used by nothing else. Its subdomains must also use HTTPS, because browsers remember that rule for a year.
- A mail server that accepts an encrypted connection.
- A firewall that lets in only 80, 443 and your own way to log in. If you can, let out only 443, the mail server and DNS.

## Start
```sh
git clone <address of the repository> sentineldesk && cd sentineldesk
sh deploy/init.sh desk.example.com    # creates deploy/.env with random secrets
nano deploy/.env                      # fill in SMTP_URL and MAIL_FROM
cd deploy
docker compose build
docker compose up -d --wait
docker compose run --rm admin src/cli/audit-seal-old.ts   # once
```

**Copy `SECRET_KEY` to a password manager now.** Without it, and the older ones in `OLD_SECRET_KEYS`, a backup is of little use: nobody's authenticator app works, and the audit trail cannot be checked.

Then create the first platform admin. The command prints a link for choosing a password:

```sh
docker compose run --rm admin src/cli/create-admin.ts "Your Name" you@example.com
```

## Back up
```sh
sh deploy/backup.sh /srv/backups       # keeps the newest 14; give another number to change it
```
Run it every night, for example with `cron`, and copy the files to another place. A backup holds every finding and piece of evidence in readable form: encrypt the disk or the copies, and never keep `SECRET_KEY` next to them.

**Try it every month.** This puts the newest backup into a second database, checks its audit trail, prints what it holds and removes it again. Nothing in use is touched:
```sh
sh deploy/restore.sh /srv/backups/sentineldesk-....dump
```

To really go back, add `--replace`. The database from before is kept under another name. Everything after the backup is missing then, so tell people.

A backup from before `SECRET_KEY` was changed also needs `--key` and the name of the key from that time, which must still be in `OLD_SECRET_KEYS`. `docker compose run --rm admin src/cli/keys-status.ts` lists the names. With `--replace`, run `keys-renew.ts` afterwards.

## Update
```sh
sh deploy/backup.sh /srv/backups
git pull
cd deploy && docker compose build --no-cache && docker compose up -d --wait
```
Migrations run before the new API starts. There is no way back for a migration except the backup.

Do it once a month, also without a new version: `--no-cache` fetches the newest repairs of the system inside the images. The base images are fixed by their digests in `deploy/Dockerfile`; put in newer ones when they exist. Then look for known holes with a scanner such as Grype. Caddy itself is a finished program: only a newer image repairs it (`asvs.md`, V15.2.1).

## Change the key
Once a year, and at once after a leak (`security-records.md`, "Keys"). People stay signed in. For about a minute, from step 3 to step 4, changes fail with an error and reading works.

1. Make a backup, and check the trail: `docker compose run --rm admin src/cli/audit-verify.ts`. Keep its numbers.
2. In `deploy/.env`, move the value of `SECRET_KEY` to the front of `OLD_SECRET_KEYS`, with a comma before any older ones. Put the output of `openssl rand -base64 32` into `SECRET_KEY`, and copy it to the password manager. Keep the old one there too.
3. `docker compose run --rm admin src/cli/keys-take-over.ts` lets the audit trail go on with the new key.
4. `docker compose up -d --wait` starts the API with it.
5. `docker compose run --rm admin src/cli/keys-renew.ts` encrypts the authenticator secrets again. People can go on working. If it stops, run it again.
6. `docker compose run --rm admin src/cli/keys-status.ts` says what still needs the old key.
7. `docker compose run --rm admin src/cli/audit-verify.ts`. The numbers must not be smaller than in step 1.

| What you see | What to do |
|---|---|
| The API does not start: "the audit trail was sealed with another key" | Step 3 is missing, or `SECRET_KEY` has a typing mistake |
| `PROBLEM ... sealed with another key` in step 3 | A key is missing in `OLD_SECRET_KEYS`. For another than the newest: `keys-take-over.ts --from <name>` |
| The old key is lost | `keys-take-over.ts --key-lost`. The check reports the break for ever, and everyone must add their app again |

Keep the old key in `OLD_SECRET_KEYS` as long as `keys-status.ts` counts seals for it. Without it the check cannot read these events, and old security events cannot be removed.

## Look after it
| When | What |
|---|---|
| Every week | `docker compose run --rm admin src/cli/audit-verify.ts`. Write down its numbers somewhere else: they only grow, also when old events are removed |
| Every year | Change the key |
| Every month | Try a backup. Update the server and the images (`security-records.md`, "Updates") |
| Somebody lost their app and all recovery codes | Make sure who asks, for example in a video call with their admin. Then `docker compose run --rm admin src/cli/remove-app.ts person@example.com` |
| Something is wrong | `docker compose ps`, then `docker compose logs --since 1h api`. An error message in the app shows a request id: search for it |

Logs stay on the server, 50 MB for each part. To keep them safe from someone who breaks into it, send them away with a Docker logging driver.
