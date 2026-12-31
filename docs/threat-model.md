# Threat model

**Security target:** OWASP ASVS 5.0 Level 2, which is 253 requirements (70 at Level 1 and 183 at Level 2). Some do not apply, such as WebRTC and OAuth. `asvs.md` records each one with its evidence.

## What we protect
1. Findings and evidence. They describe how to attack a customer's systems.
2. The separation between organizations.
3. The truth of a retest: who tested, what and when.
4. The audit trail.
5. Accounts and sessions.

## Who might attack
- A stranger on the internet.
- A signed-in person from another organization.
- A member who wants more access than their role gives.
- Someone inside who wants a finding closed without fixing it.
- Someone who has stolen a session or a password.

## Boundaries
Browser to web, web to API, API to database, API to email. Nothing from the browser is trusted, including ids, roles and hidden fields.

## Threats
M = milestone where the test must pass.

| # | Threat | Defence | Test | ASVS | M |
|---|---|---|---|---|---|
| T1 | Reading another organization's data by changing an id | Scoped client, row-level security, composite keys | Every route with another organization's ids returns 404 | V8.2.2, V8.4.1 | 1 |
| T2 | A query forgets the organization filter | Row-level security | An unfiltered query as the API's database user returns only one organization | V8.4.1 | 1 |
| T3 | Member acts as manager | Permission declared per route | Permission matrix tests | V8.2.1, V8.3.1 | 1 |
| T4 | Extra fields in the body change role or owner | Strict contracts | Unknown and forbidden fields rejected | V8.2.3, V15.3.3 | 1 |
| T5 | Password guessing or stuffing | Rate limits, breached list, same answers | Sixth failure returns 429; same body for unknown email | V6.3.1, V6.2.12 | 1 |
| T6 | Stolen or fixed session | Hashed ids, new id at sign-in, time limits, revocation | Old id returns 401 after sign-in, logout, reset, suspension | V7.2.4, V7.4.1, V7.4.2 | 1 |
| T7 | Another site sends requests as the user | Origin, header and content-type checks | Request without each one is refused | V3.5.1 | 1 |
| T8 | Reset link stolen or reused | One use, 10 minutes, hashed | Second use and late use fail | V6.4.3, V6.5.5 | 1 |
| T9 | Password alone is enough to get in | Second factor (D14) | Sign-in without the code fails | V6.3.3 | 1 |
| T10 | Script stored in a name, comment or finding | React escaping, no raw HTML, CSP | Script text shown as text; CSP header present. Findings: `findings.test.tsx`, "an evidence link opens outside" | V3.4.3 | 1, 2, 4 |
| T11 | Faking a retest under another name | Tester taken from the session | `rules.test.ts`, "takes the tester from the session" | V8.3.1 | 4 |
| T12 | Retesting your own fix, or reassigning first | Involvement history (R5), with everyone who ever owned the task (D59) | `rules.test.ts`, "R5": owner, past owner, task owner, past task owner and sender all get 403; `task-owners.test.ts`: also when they gave the task away before it was linked | V8.2.2 | 4 |
| T13 | Lowering severity to avoid evidence | R10: manager, from Critical only an admin (D52), reason, audit, not own | `rules.test.ts`, "R10": an owner and a past owner get 403; the change is audited | V8.2.3 | 4 |
| T14 | Two requests race to close, reopen or archive | Row locks and versions | Parallel requests leave a valid state. Findings: `rules.test.ts`, "cannot be outrun" and "at the same moment" | V2.3.3 | 2, 4 |
| T15 | Harmful evidence link | `https` only, opens with no referrer, never fetched by the server | `rules.test.ts`, "accepts only https links"; `findings.test.tsx`, "opens outside" | none | 4 |
| T16 | Editing the audit trail | Database rights, same transaction | Update and delete fail as the API's user; a failed audit write undoes the change | V16.4.2 | 1 |
| T17 | Secrets in logs or Git | Logging allowlist, ignored `.env`, secret scan in CI | Known test secrets never appear in logs | V16.2.1 | 1 |
| T18 | Vulnerable or malicious package | Lockfile, audit in CI, install scripts allowed by name only | CI fails on high severity | none | 1 |
| T19 | Platform admin reads customer findings | The flag gives no tenant access, and the first admin's invitation can be repeated only until someone joins (D18) | Platform admin gets 404 on tenant routes; a repeat after joining is refused | V8.2.1 | 1 |
| T20 | Avoiding the limits by claiming a different network address | The web app's start file replaces the address headers with the real one | Six guesses with six made-up addresses: the sixth gets 429 | V6.3.1 | 1 |
| T21 | A removed admin returns with an invitation they sent earlier | Suspension or losing the admin role revokes the open invitations they sent | The old link gets 404 after both | V8.3.2 | 1 |
| T22 | Someone with only the password keeps the owner out | Unfinished sessions have their own request limit and cannot end full ones; a new password clears the code limit | Twelve password-only sign-ins leave the owner signed in | V6.1.1 | 1 |
| T23 | A name that carries a phishing message or passes for the platform | Names refuse links, line breaks, invisible characters and the product's name | `review.test.ts`, "names" | V2.2.1 | 1 |
| T24 | A manager adds themself to a team to see projects hidden from them | Only admins and managers already in a team can change it, checked again after the row is locked (D26) | `teams.test.ts`: a manager in no team gets 403 on every change, also when removed while waiting | V8.2.2, V8.3.1 | 2 |
| T25 | Lists, filters or page links tell someone that a hidden project exists | One visibility rule, `projects/access.ts`, for every project, task and comment; made-up cursors are refused | Project and task list tests as someone outside the project | V8.2.2 | 2 |
| T26 | Someone takes another person's name for a moment, so that the history blames them | Audit events keep ids next to names, and the history shows a changed name (D30) | `review-work.test.ts`, "history" | V16.2.1 | 2 |
| T27 | A change is saved after its sender was suspended, demoted or taken out of the team | Each change locks the organization first, then reads the role and teams again | `review-work.test.ts`, "a change that waits" | V8.3.2 | 2 |
| T28 | One manager makes a list too large to load for the whole organization | Limits on teams (D29), paging, and a fixed number of queries | `review-work.test.ts`, "as many teams as there can be" | V2.4.1 | 2 |
| T29 | A page left open keeps its session alive for ever, because it asks for the unread number | Requests made by a timer are marked in the contract and do not count as use | `notifications.test.ts`, "asking for the number" | V7.3.1 | 3 |
| T30 | A notification tells its reader about a task they may no longer see | It holds no text, and is read through the same visibility rule as the task (D32) | `notifications.test.ts`: gone from the list and the number after leaving the project; `reminders.test.ts`: gone with the finding's owner | V8.2.2 | 3 |
| T31 | The audit trail shows names or changes from hidden projects | Role rules in one place, names looked up as the reader, changes left out when the record is hidden (D33) | `audit.test.ts`, "who sees what" and "names" | V8.2.2 | 3 |
| T32 | Someone fills another person's notifications, or creates so many late tasks that reminders stop | One unread notification for each task, kind and sender; reminders are saved in batches | `notifications.test.ts`, "ten comments"; `reminders.test.ts`, "more than one batch", also of findings | V2.4.1 | 3 |
| T33 | A finding tells a tester about a hidden project, or a developer about a hidden assessment | One place leaves out the other side, `links/present.ts`, for every page, notification and report (D38) | `findings.test.ts`, "what each reader sees"; `assessments.test.ts`, "leaves out projects" | V8.2.2 | 4 |
| T34 | Filters, page links or a duplicate's number tell someone that a hidden finding exists | Filters about a hidden project or assessment find nothing; the place of a hidden finding is refused; its number is left out | `findings.test.ts`, "a filter about something", "the place of a hidden finding" and "behind a duplicate" | V8.2.2 | 4 |
| T35 | Evidence reaches people who may see the finding but not its proof | Left out unless the reader is a participant, the owner or a manager who sees it; never in the history, audit trail or logs (D39) | `findings.test.ts`, "hides evidence from other members" | V8.2.3, V16.2.1 | 4 |
| T36 | Closing a finding as a false alarm or accepted risk to avoid the fix | Manager or admin who never owned it in this cycle, a reason, only an admin for Critical (D37) | `rules.test.ts`, "closing without a fix"; `permissions.test.ts`, "close without a fix" | V8.2.1 | 4 |
| T37 | A mistake in the API closes a finding without proof, or rewrites who tested it | Constraints and a trigger ask for a passed retest or a closure of this cycle; the API's user cannot change or delete those rows | `rules.test.ts`, "is what the database itself asks for"; `isolation.test.ts`, "never changes or removes event rows" and "never removes a finding" | V8.3.1 | 4 |
| T38 | Testing something nobody authorized, or widening the scope afterwards | Starting needs a scope, a name and a system; findings only for systems in scope; old and new scope are audited; nothing changes after completion (D44) | `assessments.test.ts`, "starts only with a scope" and "records the old and the new scope" | none | 4 |
| T39 | Two people agree to lie about the retest of a critical finding | A third person, an admin or manager without a part in it, confirms it and is recorded (R11). The database refuses to close it without them | `rules.test.ts`, "R11"; `permissions.test.ts`, "confirm a retest" | V8.3.1, V2.3.5 | 6 |
| T40 | Numbers and addresses tell how much is hidden, or that a name is taken | Both are random, whether or not something is taken (D60) | `findings.test.ts`, `numbers.test.ts`, `projects.test.ts`, `slug.test.ts` | V8.2.2 | 6 |
| T41 | Someone who only knows the password finishes the setup of an account | Adding the first authenticator app needs a link from the account's email, opened in the same browser (D62) | `email-proof.test.ts` | V6.3.3, V6.4.3 | 6 |
| T42 | An organization keeps a person against their will, or leaving orphans its work | Anyone can leave, only they can come back, and work is handed over first, under the organization's lock (D61) | `leaving.test.ts` | V8.3.2 | 6 |
| T43 | A person joins an organization that someone else than they think runs | The invitation names the active admins before joining, and says when there is none yet (D63) | `invitations.test.ts` | V2.2.1 | 6 |
| T44 | Whoever runs the database changes or removes audit events | Every event is sealed with a key outside the database, together with the seal before it. `pnpm audit:verify` names the first one that does not fit (D64) | `audit-trail.test.ts` | V16.4.2 | 6 |
| T45 | Someone at an open computer takes the account by changing its address or app | Password and a code first, a link to the new address, a mail to the old one, all other sessions end (D69) | `change-account.test.ts` | V7.5.1, V7.4.3 | 6 |
| T46 | The form for a new address tells who has an account, or sends mail to strangers | The same answer and no mail for a taken address; five requests an hour | `change-account.test.ts`, "is taken" and "five addresses" | V6.3.8, V2.4.1 | 6 |
| T47 | Error reports of the pages carry private text, or flood the log | Only kind, page pattern and script place pass the contract; 20 an hour for each network | `problems.test.ts`; `e2e/care.spec.ts` | V16.2.5, V2.4.1 | 6 |
| T48 | A link to sign in sends someone to another site afterwards | The wanted page is kept in the tab, not in the address, and only pages of the person's own organizations are opened | `kept-place.test.ts`; `e2e/care.spec.ts` | none | 6 |
| T49 | A title runs as a formula when someone opens a downloaded file | An apostrophe in front of whatever a spreadsheet would run, also behind the separators of other countries | `csv.test.ts`, "one cell"; `export.test.ts`, "runs nothing" | V1.2.10 | 6 |
| T50 | Someone takes all findings or the whole audit trail with them | Only what the page shows them, the audit trail only for admins, 20 files an hour, and an event with the number of rows before the file is sent | `export.test.ts`, "who may download what" and "what is written down" | V8.2.2, V16.2.1 | 6 |
| T51 | The order of a list or a made up cursor tells about something hidden | Lists are sorted only by what their rows show; people by last sign-in only for those who see it, and suspended people last | `sorting.test.ts`, "what the reader cannot see" and "people" | V8.2.3 | 6 |
| T52 | The search or the weekly counts tell that something hidden exists, or the log keeps what someone looked for | The access filters of the lists, also for "there are more"; a hidden number answers like a missing one; the log holds the pattern of the route only | `search.test.ts`, "who finds what" and "never writes the text"; `trend.test.ts`, "who counts what"; `e2e/search.spec.ts` | V8.2.2, V16.2.5 | 6 |
| T53 | Someone who got a replaced `SECRET_KEY` writes audit events that look right | Only `keys:take-over`, run by a person, accepts an end sealed with the old key. After it, seals of the old key count only before the first new one, and the end needs the key in use | `cli/keys.test.ts` | V11.2.2, V16.4.2 | 6 |
| T54 | A change of the key locks people out, or loses an app that someone changes meanwhile | Each secret names its key; old keys still read. The command saves only a secret that nobody changed since it was read | `cli/keys.test.ts`, `crypto.test.ts` | V11.2.2 | 6 |
| T55 | Old network addresses and sessions pile up for whoever steals the database | Removed after the times in `security-records.md`, "How long" | `remove-old.test.ts` | V14.2.4 | 6 |
| T56 | Removing old events is used to hide newer ones | A database function with a fixed age takes only the oldest; the new beginning is sealed and must fit the next event | `remove-old.test.ts`; `isolation.test.ts`, "removes an invitation only" | V14.2.4, V16.4.2 | 6 |
| T57 | A script in the page, or the next person at the computer, uses a waiting invitation | It is in a cookie no script can read, for 30 minutes. Joining needs a full session of the invited person, and the invitation that was shown | `invitations.test.ts`, "keeping an invitation"; `door.test.tsx`; `e2e/people.spec.ts` | V14.3.3 | 6 |
| T58 | Names such as `__proto__` in a request change how the code works | Strict contracts refuse them; names from outside are looked up in a `Map` or with `Object.hasOwn` | `pollution.test.ts`, `use-api-form.test.tsx`, `tasks.test.tsx` | V15.3.6 | 6 |

## Known limits
- A downloaded file is out of the app's hands. The audit trail says who took how many findings, tasks or events, when, and with which filters.
- An organization with one person cannot close findings, because nobody else can retest or decide.
- The notes of a retest are shown to everyone who sees the finding. Someone who writes the attack or a password there shares it with the whole project.
- Whoever may see evidence and is a manager can remove it, also after the finding is closed. The history shows that it happened, but not what was removed. The link of a retest itself can never be removed.
- Two people can still agree to lie about the retest of a finding below Critical, and three about a critical one. The app records who said what; it cannot check the evidence. Lowering a finding from Critical does not take away its second person (R11).
- An organization in which every admin and manager worked on a critical finding cannot close it as fixed until someone else gets one of those roles.
- Whoever has both the database and the API's `SECRET_KEY` can write a trail that looks right. Someone with the database alone can take away the newest events together with the end of the chain, if the API was stopped: keep the numbers that `pnpm audit:verify` prints somewhere else, and compare. After a leak of the key, everything up to its replacement could have been rewritten: compare with a backup from before. Backups can be opened with the key of their time, and encrypting an authenticator secret again does not change the secret. Sending logs to a separate system (V16.4.3) and a secrets vault (V13.3.1) depend on hosting.
- The length of a finding's number shows roughly how many findings an organization has: five digits come after about a thousand.
- A platform admin who uses a second, private address can still become the first admin of an organization nobody has joined. The invitation and the People page show that address.
- Whoever gets a forwarded invitation link sees the names and email addresses of the organization's admins.
- Someone can move their account to a private address. The other admins of each of their organizations get an email with both addresses, but nothing stops the move, and an organization without another admin has nobody to tell.
- Two teams that had the same name before D72 keep it.

## Testing boundaries
Security tests run only against local SentinelDesk. Automated scans use OWASP ZAP. Burp Suite testing is done by the project owner.

### OWASP ZAP, 25 December 2026
ZAP 2.17.1 against the server setup of `deployment.md` on a developer's computer, signed in as the admin of the sample organization. For the scan alone the request limits were switched off, because they had stopped most of a first try.

- About 4,200 requests reached 17 routes of the API, 5 of them routes that change data, besides the pages. No answer was a server error, and the audit trail was whole afterwards.
- **"Path Traversal" (high, low confidence):** false. It created a team with the name "teams". The API opens no file for a request.
- **"Absence of Anti-CSRF Tokens" (medium, low confidence):** false. Changes need the app's own origin, its own header and JSON (`architecture.md`, "CSRF").
- The other four were remarks without a risk.

Not covered: routes with an id in the address, and mistakes in the rules about who may do what. The tests cover those, and Burp Suite should too.

### Burp Suite, 26 December 2026
30 requests were sent through Burp Suite Community 2026.10.1 to a local copy with sample data, commit `70554c6`. They were written by the same assistant that built the app, and sent by a program. The Community Edition has no scanner. The project owner has a guide to repeat them by hand and to try their own.

- **Tried:** no session and a changed one; another organization, by its address and by the ids of its records; hidden records in the own organization; actions of a higher role; extra fields; changes from another website; database code and a script as text; a list that is too long; retesting one's own fix and confirming one's own retest; five equal changes at once; an old session after signing out; deleting the audit trail; which emails have an account; guessing a password.
- **Result:** every answer was the expected one. The script in a comment was shown as text.
- **By the owner, 31 December 2026:** the project owner went through the 18 attacks of the guide by hand, on commit `b0b19c8`, and found nothing wrong. The log of the test copy shows the expected answers and no server error. What only a browser shows (the cookie, the headers, the script as text) rests on what the owner saw. One attack is still to be repeated: for the five equal changes at once, another request with an old version was sent, so all five were refused and the race itself was not tried by hand. `tasks.test.ts` covers it ("lets one of two parallel changes win"). The owner is not an independent tester.
