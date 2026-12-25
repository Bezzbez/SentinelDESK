# Architecture

A modular monolith: one web app, one API, one PostgreSQL database.

```mermaid
flowchart LR
  B[Browser] -->|HTTPS, one origin| W[Next.js web]
  W -->|proxies /api| A[Express API]
  A -->|limited database user| P[(PostgreSQL)]
  A --> M[Email: Mailpit locally]
```

- The browser talks only to the web origin. The API port is not public.
- The web app renders and forwards. It holds no database access and decides no permissions.
- The first page someone loads brings its data with it: see "The first page".
- The web app runs through `apps/web/server.mjs`, never `next start`: Next passes on a network address that a visitor made up, and the rate limits depend on that address. Behind a load balancer, set `TRUSTED_PROXIES` to the number of proxies.
- Sessions, rate limits and notifications live in PostgreSQL. No Redis.

## Repository
| Path | Holds | May import |
|---|---|---|
| `apps/web` | Pages, components, API client | `contracts` |
| `apps/api` | Modules, middleware, rules | `contracts`, `database` |
| `packages/contracts` | Zod schemas and the types made from them | nothing internal |
| `packages/database` | Prisma schema, migrations, seed, scoped client | nothing internal |

A lint rule enforces the last column.

## Inside an API module
`src/modules/<name>/` has:
- `routes.ts`: URL, contract, required permission.
- `service.ts`: product rules and the transaction.
- `repository.ts`: queries, only through the scoped client.
- `*.test.ts`: next to the code.

Projects, tasks and comments are reached only through `src/modules/projects/access.ts`. It decides who sees a project, and answers 404 before 403. `src/modules/links/access.ts` does the same for findings and assessments.

The API also says what the reader may do with a finding or an assessment (`may`). The pages show buttons by it. The change itself is checked again after locking, and `findings/permissions.test.ts` compares the two for each role.

A change to another module's records goes through that module's service or through `src/modules/links`. Reading may use another module's repository or its access filter, so that every page counts and hides the same way. The parts of R1 to R10 that both tasks and findings need live in `src/modules/links`. The rules about one finding alone, such as asking for a reason, are in `src/modules/findings/service.ts`.

`src/modules/search` answers `GET /orgs/:org/search?text=` for the search of every page. It has no filter of its own: each kind is read through the access filter and the search of its list. It returns a few of each kind and whether there are more, but never how many. Its number of queries does not grow with what is found: at most two more when there are tasks or people among it.

`GET /orgs/:org/findings/trend` counts the findings opened and closed in each of the last 12 weeks, from Monday to Sunday in the organization's time zone. Weeks before the organization existed are left out. `data-model.md` says where the dates come from.

## Request path
1. Assign a request id, set security headers, limit body size to 100 KB.
2. Check rate limits.
3. For anything that changes data, check CSRF (below).
4. Load the session, account and membership.
5. Validate params, query and body with Zod. Unknown fields are rejected.
6. Check visibility, permission and state, in the order given in `permissions.md`.
7. Run the change and its audit event in one transaction. The event is sealed as the last step of it.
8. Return the contract's response shape and nothing else, or the file that the contract names.

A route without a declared permission fails at startup.

## The first page
A page that waits for its code, then for "who am I", then for its data shows nothing for seconds on a slow connection. So when a browser loads a work page, the web server asks the API for the session and the page's main data and sends the page complete.

- `apps/web/src/features/shell/first-view.ts` asks as the visitor: only with their `__Host-session` cookie and their real address in `X-Forwarded-For`. The API decides everything, as for any other request, and its limits count the visitor.
- Every request has its own query client, and nothing is kept: neither by the web server nor by the browser, because pages are `no-store`.
- When there is any doubt, the page comes empty and the browser asks by itself, as it does for every later page. That is so without a session, with one that ended or still needs its code, after 2 seconds without an answer, and for a single request that fails. Signing in again and the kept page therefore have one path.
- `asks.ts` lists what each page asks for, for the server and for the browser.
- The answers count only while the first page starts (`prepare.ts`). Next may draw the same frame again later, and then they are old.
- The server cannot know the reader's time zone, so `Moment` keeps the place of a time and fills it in the browser. It must not send style attributes, because the Content Security Policy refuses them: use classes, or draw that part after `useHydrated()`. `e2e/speed.spec.ts` looks for them.
- What someone types or presses before the code has arrived is remembered and done afterwards (`early.ts`).

## Tenant isolation: three layers
1. **Scoped client.** Services receive a database client already bound to one organization. The raw client is importable only inside `packages/database`, by lint rule.
2. **Row-level security.** Each request's transaction sets the organization id, and PostgreSQL policies hide every other organization's rows. With no id set, no rows are returned.
3. **Composite foreign keys.** Links between tenant tables include the organization id, so a task in A cannot point to a finding in B.

The API's database user does not own the tables, cannot bypass row-level security, and has no update or delete right on audit tables. Migrations run as a different user.

## API conventions
- Base path: `/api/v1`. Tenant routes: `/api/v1/orgs/:org/...`, where `:org` is a slug checked against membership.
- GET reads. POST creates or runs an action such as `/findings/106/retests`. PATCH edits fields. No GET changes data.
- Lists use cursors: `?limit=50&cursor=...`, at most 100. Teams (limited by D29) come in one answer.
- Sorted lists take `?sort=priority`, or `?sort=-priority` for the other direction. The contract names the orders and the default. Equal rows have a fixed order down to the id, and empty values come last in both directions. The cursor holds the values of the last row, so it fits only the order it came from (`core/order.ts`).
- A list is sorted only by what its rows show the reader.
- Dates without a time (`due`, `start`) are `YYYY-MM-DD`. Timestamps are UTC ISO 8601.
- Edits send the `version` they read. A stale version returns 409.
- OpenAPI is generated from the Zod contracts.

### Files
`POST .../export` answers with a list as a CSV file. The contract says `file: 'csv'`, and the route returns what `core/csv.ts` makes. It takes the filters and the order of the list, and gets its rows from the same service, so it can never hold more than the page shows.

- It is a POST because the download can be recorded and is protected against other sites like a change.
- All pages are read from one moment, in a transaction that can only read. The file is complete before the first byte is sent: a refusal still has its status and words, and a slow network holds no database connection.
- What `audit` was given is saved after reading and before sending. If that fails, there is no file.
- At most 10,000 rows and 10 MB. `X-Rows-Left-Out` says that there were more, `X-Row-Count` how many are in the file, and the page says it in words.
- UTF-8 with a byte order mark, commas, CRLF. A text that a spreadsheet would run as a formula gets an apostrophe in front.
- Evidence, descriptions and the notes of retests are never in a file.

Error shape, the same everywhere:

```json
{ "error": { "code": "RETEST_NEEDS_EVIDENCE", "message": "A critical finding needs a link to evidence before it can close.", "fields": { "evidenceUrl": "Required" }, "requestId": "..." } }
```

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | No valid session |
| 403 | Visible, but not allowed |
| 404 | Missing, not visible, or another organization's |
| 409 | A product rule or a newer version stopped it |
| 429 | Too many requests |

## Sessions and cookies
- The session id is 256 random bits. The database stores only its SHA-256 hash.
- Cookie: `__Host-session`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`.
- Ends after 1 hour without use or 24 hours in total.
- Up to 10 full sessions per person. An eleventh ends the oldest. Sessions still waiting for a code do not count, so someone with only the password cannot push the owner out.
- A new id is issued at sign-in and after re-entering the password.
- Requests the web app makes on a timer are marked `background` in the contract. They need a session but do not extend it.
- A password change or reset ends all other sessions. Suspension ends all of them. Leaving an organization ends none, because sessions are shared with the person's other organizations.
- `__Host-invitation` holds the token of an invitation for 30 minutes, so that its owner can sign in first. The API sets it only for someone with an account, and joining needs their full session as well. Joining, a dead link and signing out remove it, except when they sign out to switch to the invited account. The page keeps only a note in the tab that an invitation waits, that holds nothing but a time.
- `__Host-email-proof` holds a one-time token for 10 minutes after someone used a link sent to their email. Signing in uses it up. Adding the first authenticator app needs it, or a link of its own.

## Seals of the audit trail
Events are saved only with `saveAuditEvent` and `saveSecurityEvent` of `packages/database`, inside a transaction. When that transaction ends, the package seals what it saved (`data-model.md`, "Seals").

- `pnpm audit:verify` checks every chain, 500 events at a time, while the API may be running. It prints one line for each organization, with the first problem or the number of events, and exits with 1 when there is a problem. It prints ids, numbers and times, and nothing else about an event.
- `pnpm audit:verify --key <name>` checks a backup from before a change of the key.
- `pnpm keys:take-over`, `keys:renew` and `keys:status` replace `SECRET_KEY` (`deployment.md`, "Change the key"). The API does not start when a chain ends with another key than its own.
- `pnpm audit:seal-old` seals the events from before Milestone 6. It works once. Until it has run, the check reports a problem, also on a new database.
- The API logs an error when it finds that the end of a chain was changed.
- Write down the numbers of a check, somewhere else than on the database's computer. They only grow: a smaller number means that an older copy of the database was put back.

## Removing old records
The API removes what `security-records.md`, "How long", names, once an hour in batches of 500 (`src/modules/retention`). Two processes can do it at once: a row that someone uses is skipped until next time. The database decides what is old enough.

## Names from outside
Objects are not used to look up names that come from a request or a saved event: names such as `constructor` exist on every object. Use a `Map`, a Zod enum or `Object.hasOwn`. The contracts are strict, so a body with `__proto__` is refused (`test/pollution.test.ts`).

## CSRF
State-changing requests must pass all of these: `Content-Type: application/json`, an `X-SentinelDesk: 1` header, and an `Origin` equal to the web origin. The API sends no CORS permission, so another site cannot add the header.

## Passwords and email links
- Argon2id with 19 MiB memory, 2 iterations and 1 lane at minimum. This is the ASVS 5.0 minimum; raise it if sign-in stays under 500 ms.
- 12 to 128 characters, any characters, paste allowed, no forced rotation.
- Rejected if on a local list of breached and common passwords, or if it is mainly the product, organization or person's name.
- Reset links, the link before the first authenticator app and the link to a new address work once and last 10 minutes. Each works only for its own purpose. Invitations work once and last 7 days. Only hashes are stored.
- Sign-in, reset and registration give the same answer whether or not the email exists.

## Rate limits (starting values)
| Action | Limit |
|---|---|
| Sign-in | 5 failures per account and IP in 15 minutes, 50 per IP in 15 minutes |
| Wrong passwords for one account from everywhere | after 30 in a day, one warning email; never a block |
| Codes | 5 in 15 minutes and 20 wrong ones a day per account; a new password clears both |
| Password reset | 3 per account and IP per hour, 10 per account per hour, 20 per IP per hour |
| Link before the first authenticator app | 3 per account and IP per hour, 10 per account per hour |
| New recovery codes | 5 per person per hour |
| Link to a new email address | 5 per person per hour |
| Problem reports of the pages | 20 per network per hour |
| Requests open at once | 20 per signed-in person |
| Files | 20 per person per hour, one at a time |
| Invitations | 50 per organization per day |
| Searches | 240 per person per minute, one for each pause in the typing |
| Other changes | 120 per person per minute |
| Reads | 600 per person per minute |

Sign-in limits combine account and IP so that a stranger cannot lock someone out. An IPv6 address counts as its /64 network, because one home connection owns all of it. Someone who knows the password can pause the code step, but the owner gets an email and a new password ends the pause.

## Logging and errors
- JSON logs with request id, person id, organization id, route, status and duration. The route is its pattern, so what someone searched for is never in them.
- An allowlist decides what is logged. Bodies, cookies, tokens and evidence links are never on it. The history and the audit trail do not hold evidence either (D39).
- Unexpected errors return a generic message and the request id.

## Content Security Policy
Scripts from the app's own origin with a per-request nonce, also for the one script inside work pages (`early.ts`), `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`. Fonts and libraries are self-hosted. The prototype loads them from public CDNs; the app must not.

## Testing
| Kind | Tool | Covers |
|---|---|---|
| Unit | Vitest | Rules R1 to R11, dates, labels |
| API | Vitest with a real PostgreSQL | Every endpoint: allowed, 401, 403, 404 |
| Isolation | Vitest | Every route called with another organization's ids |
| End to end | Playwright | The main journeys at 1440, 1366, 1200 and 390 wide |

The isolation suite reads the route list, so a new route without a case fails the build.
