# Security records

What ASVS asks to have written down. Rules for passwords, sessions, limits and logs are in `architecture.md`, and who may do what in `permissions.md`.

## Data
| Level | What | Rules |
|---|---|---|
| Secret | Passwords, session ids, links from emails, recovery codes, authenticator secrets, `SECRET_KEY`, database and mail passwords | Stored only as a hash, or encrypted when it is needed again. Never in logs, answers, the audit trail or Git |
| Confidential | Findings, evidence, retests, assessments, reports, comments, projects and tasks | Only for people `permissions.md` names. Encrypted on the way. Never in logs. Evidence is also left out of the history and the audit trail. Not cached |
| Personal | Names, email addresses, network addresses of sign-ins, names of browsers | Not in request logs. Network addresses only in security events |
| Internal | Ids, times, results of requests | May be logged |

## How long
| What | Kept | Removed by |
|---|---|---|
| Findings, their history, work, audit events of an organization | As long as the organization, because they are evidence. They hold names, and the email addresses of invited people | Nothing |
| Security events, with network addresses | 12 months | The API |
| Invitations | 12 months after they end. The audit event of sending one stays | The API |
| Sessions | 30 days after they end. Only the time of the last visit stays, for the People page | The API |
| Links from emails | 30 days after they end | The API |
| Counters of rate limits | 1 hour after they end | Their library |
| Accounts and notifications | As long as the account or the organization | Nothing |
| Backups | The newest 14 (`deployment.md`) | `backup.sh` |

This is our recommendation; the project owner can change it. The API removes old records once an hour, 500 at a time. The times are in the database function `kept_since`, and a new migration changes them. The API's database user cannot remove anything younger. A backup keeps what was removed since, until the backup itself is gone.

Security events go only from the oldest on. The place where the rest begins is sealed, so a removed event shows if it was not old enough or not the oldest (`data-model.md`, "Seals"). When the oldest part of the trail does not fit its seals, nothing is removed and the API logs an error.

## Keys
| Key | Used for | Made by | Lives in | Replaced |
|---|---|---|---|---|
| `SECRET_KEY`, 256 bits | AES-256-GCM of authenticator secrets; HKDF-SHA-256 makes the key for the seals from it | `openssl rand` or `env:init` | `.env`, given only to the API and its commands. One copy in a password manager | Once a year, and after a leak: `deployment.md`, "Change the key" |
| Older `SECRET_KEY`s | Reading authenticator secrets that are not renewed yet; checking older seals. Never for anything new | They were `SECRET_KEY` | `OLD_SECRET_KEYS` in `.env`, and the password manager | Taken out when nothing needs them |
| Seal key, 256 bits | HMAC-SHA-256 of audit events | From `SECRET_KEY` | Memory of the API | With `SECRET_KEY` |
| Certificate | HTTPS | Caddy | Volume `certificates` | By Caddy, before it ends |
| Database passwords | Owner: migrations and backups. App: the API | `openssl rand` or `env:init` | `.env` | `ALTER ROLE`, then `.env` |

No key is used for two purposes, and none is in Git. Other algorithms: Argon2id for passwords and recovery codes, SHA-256 for random tokens, HMAC-SHA-1 for the codes of authenticator apps because the apps support nothing else everywhere.

### The life of `SECRET_KEY`
After [NIST SP 800-57 Part 1, Revision 5](https://doi.org/10.6028/NIST.SP.800-57pt1r5).

| State | What it means here |
|---|---|
| Made (pre-activation) | 32 random bytes from `openssl rand` on the server. Copied to a password manager that only the people who run the service can open. Never sent by mail or chat |
| In use (active) | It is `SECRET_KEY`. One year: NIST suggests about that for a key that others are made from, and at most two for encrypting and sealing (section 5.3.6, table 1). Also replaced when someone leaves who could read it |
| Replaced (deactivated) | It is in `OLD_SECRET_KEYS` and makes nothing new. For authenticator secrets it is needed until `keys-status.ts` says it is not: minutes. For seals it is needed as long as the events: about 12 months for security events, and as long as the organizations for their audit events. That is longer than NIST's general advice, because evidence is worth nothing when nobody can check it |
| Leaked (compromised) | See below |
| Destroyed | Taken out of `.env` and the password manager when `keys-status.ts` shows no seals for it, and no backup from its time is kept. Without it those backups are of no use, which is wanted |

`key_id` names the key that made a secret or a seal. It is made from the key with HMAC and tells nothing about it, so it may be shown and logged.

### If the key leaks
1. Change it at once (`deployment.md`, "Change the key"). From the take-over on, nobody can add or change events with the old key without `audit-verify.ts` noticing.
2. Compare the trail with numbers or a backup from **before the leak**. Someone who had both the key and write access to the database could rewrite everything up to the take-over, and it looks right. No key change can prove otherwise.
3. If the database or a backup may have been read as well, the secrets of the authenticator apps are known. Encrypting them again does not change them. Remove everyone's app (`remove-app.ts`), so that they add a new one.
4. Delete backups from before the change when you no longer need them: the old key opens them.

## Connections
| From | To | How |
|---|---|---|
| Browser | Caddy | HTTPS |
| Caddy | Web app | HTTP inside the server |
| Web app | API | HTTP inside the server |
| API | PostgreSQL | Inside the server, or with a checked certificate |
| API | Mail server | TLS with a checked certificate |
| Caddy | Certificate authority | HTTPS |

The server never opens an address that a person typed. A link to evidence is opened by the reader's browser.

## Logs
| Log | Holds | Where | Who reads it |
|---|---|---|---|
| Requests and errors of the API | Time, request id, person and organization id, route, result, duration. For errors the kind and place | Output of the container, JSON | Whoever runs the server |
| Problems of the pages | Kind, page pattern, place in the script (`POST /problems`) | Same | Same |
| Security events | Sign-ins, failures, changes to an account, with the network address | Table `security_event`, sealed | Whoever runs the server |
| Audit trail | Changes in an organization, with who and why | Table `audit_event`, sealed | Admins; others as in `permissions.md` |
| Caddy, web app, PostgreSQL | Start, stop and errors | Output of the containers | Whoever runs the server |

## Updates
Known holes in packages and images are closed within these times after they are published. Everything else is updated once a month.

| Severity | Time |
|---|---|
| Critical, or already used in attacks | 2 days |
| High | 7 days |
| Medium | 30 days |
| Low | 90 days |

CI fails on high and critical ones (`pnpm audit`). Packages come only from the npm registry, with a hash in `pnpm-lock.yaml`, and are at least one day old. `pnpm sbom --sbom-format cyclonedx` writes the full list.

## Work that takes long
| What | Protection |
|---|---|
| Hashing passwords and recovery codes | Limits for each account and network |
| Lists, search and the map | Pages of at most 100, limits of D29 and D50, a fixed number of queries |
| Files | One at a time and 20 an hour for each person, at most 10,000 rows, 10 MB and 25 seconds |
| Reports | At most 500 findings and 2,000 pieces of evidence |
| Reminders | Once a minute, in batches |
| Removing old records | Once an hour, 500 at a time |
| Checking the audit trail | Only from the command line, 500 events at a time |

One person can have 20 requests open at once. The web app stops waiting after 20 seconds.
