# Threat model

**Security target:** OWASP ASVS 5.0 Level 2, which is 253 requirements (70 at Level 1 and 183 at Level 2). Some do not apply, such as WebRTC and OAuth. Milestone 6 records each as passed, failed or not applicable, with evidence. Until then we claim nothing.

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
| T12 | Retesting your own fix, or reassigning first | Involvement history (R5) | `rules.test.ts`, "R5": owner, past owner, task owner, past task owner and sender all get 403 | V8.2.2 | 4 |
| T13 | Lowering severity to avoid evidence | R10: manager, reason, audit, not own | `rules.test.ts`, "R10": an owner and a past owner get 403; the change is audited | V8.2.3 | 4 |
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
| T30 | A notification tells its reader about a task they may no longer see | It holds no text, and is read through the same visibility rule as the task (D32) | `notifications.test.ts`: gone from the list and the number after leaving the project | V8.2.2 | 3 |
| T31 | The audit trail shows names or changes from hidden projects | Role rules in one place, names looked up as the reader, changes left out when the record is hidden (D33) | `audit.test.ts`, "who sees what" and "names" | V8.2.2 | 3 |
| T32 | Someone fills another person's notifications, or creates so many late tasks that reminders stop | One unread notification for each task, kind and sender; reminders are saved in batches | `notifications.test.ts`, "ten comments"; `reminders.test.ts`, "more than one batch" | V2.4.1 | 3 |
| T33 | A finding tells a tester about a hidden project, or a developer about a hidden assessment | One place leaves out the other side, `links/present.ts`, for every page, notification and report (D38) | `findings.test.ts`, "what each reader sees"; `assessments.test.ts`, "leaves out projects" | V8.2.2 | 4 |
| T34 | Filters, page links or a duplicate's number tell someone that a hidden finding exists | Filters about a hidden project or assessment find nothing; the place of a hidden finding is refused; its number is left out | `findings.test.ts`, "a filter about something", "the place of a hidden finding" and "behind a duplicate" | V8.2.2 | 4 |
| T35 | Evidence reaches people who may see the finding but not its proof | Left out unless the reader is a participant, the owner or a manager who sees it; never in the history, audit trail or logs (D39) | `findings.test.ts`, "hides evidence from other members" | V8.2.3, V16.2.1 | 4 |
| T36 | Closing a finding as a false alarm or accepted risk to avoid the fix | Manager or admin who never owned it in this cycle, a reason, only an admin for Critical (D37) | `rules.test.ts`, "closing without a fix"; `permissions.test.ts`, "close without a fix" | V8.2.1 | 4 |
| T37 | A mistake in the API closes a finding without proof, or rewrites who tested it | Constraints and a trigger ask for a passed retest or a closure of this cycle; the API's user cannot change or delete those rows | `rules.test.ts`, "is what the database itself asks for"; `isolation.test.ts`, "never changes or removes event rows" and "never removes a finding" | V8.3.1 | 4 |
| T38 | Testing something nobody authorized, or widening the scope afterwards | Starting needs a scope, a name and a system; findings only for systems in scope; old and new scope are audited; nothing changes after completion (D44) | `assessments.test.ts`, "starts only with a scope" and "records the old and the new scope" | none | 4 |

## Known limits
- Two people can agree to lie about a retest. The app records who said what; it cannot check the evidence.
- A database owner can still edit audit rows. Sending logs to a separate system (V16.4.3) and a secrets vault (V13.3.1) depend on hosting, chosen in Milestone 6.
- An organization with one person cannot close findings, because nobody else can retest or decide.
- One manager alone can lower a Critical finding to High with a reason, and then close it without a fix, although only an admin may do that to a Critical one. In the same way they can pass a retest without evidence after lowering it to Medium. The history shows both steps (Q5).
- Someone who owned a task and handed it over before the finding was linked to it is not remembered, and could retest the fix (D41).
- Finding numbers count up for the whole organization, so a gap says that a hidden finding exists (D51).
- The notes of a retest are shown to everyone who sees the finding. Someone who writes the attack or a password there shares it with the whole project.
- Whoever may see evidence and is a manager can remove it, also after the finding is closed. The history shows that it happened, but not what was removed. The link of a retest itself can never be removed.
- Project addresses are numbered when a name is taken. A manager who creates "Acme" and gets `acme-2` learns that another project has that address, but nothing else about it.
- A platform admin who uses a second, private address can still become the first admin of an organization nobody has joined. The People page shows them.
- An organization can restore someone it suspended and then end their sessions again. The audit trail shows it. The answer is letting people leave an organization, which is not planned yet.
- An account that was created but never got an authenticator app can be finished by anyone who knows its password. The owner gets an email when an app is added.

## Testing boundaries
Security tests run only against local SentinelDesk. Automated scans use OWASP ZAP. Burp Suite testing is done by the project owner.
