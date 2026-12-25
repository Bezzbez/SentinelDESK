# Security records

What ASVS asks to have written down. Rules for passwords, sessions, limits and logs are in `architecture.md`, and who may do what in `permissions.md`.

## Data
| Level | What | Rules |
|---|---|---|
| Secret | Passwords, session ids, links from emails, recovery codes, authenticator secrets, `SECRET_KEY`, database and mail passwords | Stored only as a hash, or encrypted when it is needed again. Never in logs, answers, the audit trail or Git |
| Confidential | Findings, evidence, retests, assessments, reports, comments, projects and tasks | Only for people `permissions.md` names. Encrypted on the way. Never in logs. Evidence is also left out of the history and the audit trail. Not cached |
| Personal | Names, email addresses, network addresses of sign-ins, names of browsers | Not in request logs. Network addresses only in security events |
| Internal | Ids, times, results of requests | May be logged |

**How long:** findings, their history and audit events are kept as long as the organization, because they are evidence. Nothing deletes security events or ended sessions yet. Whoever runs the service must decide on a time for these.

## Keys
| Key | Used for | Made by | Lives in | Replaced |
|---|---|---|---|---|
| `SECRET_KEY`, 256 bits | AES-256-GCM of authenticator secrets; HKDF-SHA-256 makes the key for the seals from it | `openssl rand` or `env:init` | `.env`, given only to the API. One copy in a password manager | Not possible yet without setting up every authenticator app again. See `data-model.md`, "Seals" |
| Seal key, 256 bits | HMAC-SHA-256 of audit events | From `SECRET_KEY` | Memory of the API | With `SECRET_KEY` |
| Certificate | HTTPS | Caddy | Volume `certificates` | By Caddy, before it ends |
| Database passwords | Owner: migrations and backups. App: the API | `openssl rand` or `env:init` | `.env` | `ALTER ROLE`, then `.env` |

No key is used for two purposes, and none is in Git. Other algorithms: Argon2id for passwords and recovery codes, SHA-256 for random tokens, HMAC-SHA-1 for the codes of authenticator apps because the apps support nothing else everywhere.

If `SECRET_KEY` leaks: the thief also needs the database to use it. Treat both as read, replace the key, and have everyone add their app again.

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
| Checking the audit trail | Only from the command line, 500 events at a time |

One person can have 20 requests open at once. The web app stops waiting after 20 seconds.
