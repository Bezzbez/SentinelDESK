# Data model

The first Prisma schema follows this file. Every tenant table has `id` (UUID), `organization_id`, `created_at`, `updated_at` and `version`, plus a unique key on `(organization_id, id)` for composite foreign keys. These are not repeated below.

```mermaid
erDiagram
  ORGANIZATION ||--o{ MEMBERSHIP : has
  USER ||--o{ MEMBERSHIP : holds
  ORGANIZATION ||--o{ PROJECT : owns
  PROJECT ||--o{ TASK : contains
  ORGANIZATION ||--o{ ASSESSMENT : owns
  ASSESSMENT ||--o{ FINDING : records
  ASSESSMENT }o--o{ SYSTEM : "may test"
  SYSTEM ||--o{ FINDING : "is affected by"
  TASK |o--o{ FINDING : fixes
  FINDING ||--o{ RETEST : "is checked by"
  FINDING ||--o{ CLOSURE : "is closed without a fix by"
```

## Accounts (Milestone 1, not tenant tables)
| Table | Main fields |
|---|---|
| `user` | email (unique, lower case), name, password_hash, status (active, suspended), is_platform_admin, last_seen_at (from sessions that were removed) |
| `totp_credential` | user_id, secret and key_id, next_secret and next_key_id (while moving to another app), confirmed_at. A key_id names the key that encrypted the secret |
| `session` | token_hash (unique), user_id, last_used_at, expires_at, revoked_at, user agent, email_proven_at (setup step only) |
| `one_time_token` | token_hash (unique), purpose (password reset, first app, email proof, new email), new_email, user_id, expires_at, used_at |
| `rate_limit` | key, points, expires_at |
| `security_event` | user_id (optional), kind, ip, request_id, at |
| `security_event_start` (Milestone 6) | One row: number, last_seal, key_id, seal. Where the events begin after old ones were removed |

## Organizations (Milestone 1)
| Table | Main fields |
|---|---|
| `organization` | name, slug (unique), time_zone, status, activated_at (when the first person joined), finding_count (how many findings there are) |
| `membership` | user_id, role (admin, manager, member), status, left_at. Unique per person and organization |
| `invitation` | email, role, token_hash, invited_by, expires_at, accepted_at |
| `audit_event` | actor_id, actor_name, action, record_type, record_id, changes, reason, request_id, at |
| `audit_seal` (Milestone 6) | event_id, number (its place in the chain), format, key_id, later, after_break, seal. Without an organization: the seal of a `security_event` |
| `audit_chain` (Milestone 6) | one row for each chain: number and last_seal (where it ends), key_id, seal |

## Work (Milestone 2)
| Table | Main fields |
|---|---|
| `team`, `team_member` | name; team and membership |
| `project` | name, slug, summary, lead_id, status, ends_on |
| `project_member`, `project_team` | who has access, directly or through a team |
| `task` | project_id, title, description, owner_id, status, priority, starts_on, ends_on, done_at |
| `task_ownership` | task_id, membership_id: everyone who ever owned the task |
| `comment` | task_id, author_id, body, edited_at, deleted_at |

## Notifications (Milestone 3)
| Table | Main fields |
|---|---|
| `notification` | recipient_id, kind (four about tasks, nine about findings), task_id or finding_id, actor_id, ends_on (reminders only: the end or due date), read_at, archived_at (only what is read) |

## Security Lab (Milestone 4)
| Table | Main fields |
|---|---|
| `assessment` | name, scope, authorized_by, authorization_note, starts_on, ends_on, status |
| `assessment_participant` | assessment and membership |
| `system` | name, kind, environment |
| `assessment_system` | assessment and system: what is in scope |
| `finding` | number, assessment_id, system_id, task_id (optional), task_ends_on, title, description, fix, severity, status, owner_id, due_on, asvs_ref, cycle, closing_retest_id, closing_closure_id, confirming_retest_id (the passed retest that waits for a second person), needs_second_person (it was critical since it was last opened; only the database sets it) |
| `finding_involvement` | finding_id, membership_id, cycle, role (owner, task owner, sent to retest) |
| `retest` | finding_id, cycle, tester_id, result, notes, evidence_url, severity_at_test, at |
| `retest_confirmation` (Milestone 6) | retest_id, confirmer_id, confirmed (false: sent back), notes, at |
| `closure` | finding_id, cycle, kind (false alarm, duplicate, accepted risk), reason, approver_id, severity_at_close, duplicate_of_id, review_on, at |
| `evidence_link` | finding_id, label, url, note, added_by |

## Notes
- **People references** such as owner, lead and tester point to `membership`, not `user`. An owner is therefore always in the same organization.
- **Someone who left** keeps their membership row, with `left_at` and the status suspended, so their name stays on their work. Lists leave them out, and only an invitation they accept makes the same row active again.
- **Finding numbers** are random, unique in each organization and shown as `SD-4821`. They have at least four digits, and more as an organization fills up. Findings from before milestone 6 keep the numbers that counted up.
- **Cycle** starts at 1 and rises each time a closed finding is reopened. R5 checks involvement in the current cycle.
- **`finding.task_ends_on`** copies the end date of the linked task. It is part of the foreign key, with `on update cascade`, so it always equals the task's date (D40).
- **Join tables**, `finding_involvement` and `task_ownership` have no `id` or `version`: what they join is their key. `retest` and `closure` have no `version`, because they never change.
- **Project addresses** (`slug`) are made from the first name and four random letters or digits, such as `tenant-isolation-7k2m`. They never change, so links keep working after a rename.
- **Deleted comments** keep their row and place, but the text is emptied.
- **Names** and the titles of tasks and findings sort by the `und-x-icu` collation, so é comes next to e.
- **Names in audit rows** are copied, so history stays readable if someone is renamed.

## Rules the database enforces
- `starts_on <= ends_on` on tasks and assessments.
- A finding has a `task_ends_on` exactly when it has a task.
- A finding's system is in the scope of its assessment (`assessment_system`).
- A task has a `done_at` exactly when its status is done.
- A deleted comment has no text.
- A closed finding has either a `closing_retest_id` or a `closing_closure_id` (D37 in `decisions.md`), never both. One that is not closed has neither. Both must belong to the same finding and its present cycle, and the retest must have passed.
- When a finding was opened and closed is not stored a second time. Opened: `finding.created_at`, and for a later cycle the first `finding_involvement.created_at` of that cycle, which is written in the step that reopens it. Closed: `at` of the closure, of the passed retest, or of the confirmation if a second person had to confirm.
- A closure has a `duplicate_of_id` exactly when it is a duplicate, never its own finding, and a `review_on` exactly when it is an accepted risk.
- A passed retest with `severity_at_test` of critical or high must have an `evidence_url`.
- A retest of a critical finding closes it only with a `retest_confirmation` that says yes. Its author is neither in `finding_involvement` nor a tester of that finding in the same cycle. A finding with a `confirming_retest_id` has the status retest.
- `retest.evidence_url` and `evidence_link.url` start with `https://`. Evidence without a link has a note.
- A notification is about exactly one task or one finding.
- A trigger adds the owner of a task to `task_ownership` whenever a task gets one.
- A reminder has a date and no sender, and comes once for each person, kind, date, and task or finding.
- The API's database user cannot save an `audit_event` or a `security_event` without its seal. This is checked when the transaction ends.
- The time of a retest, a confirmation and a closure comes from the database's clock.
- One organization cannot reference another's rows (composite keys).
- The API's database user can insert and read `audit_event`, `security_event`, `audit_seal`, `retest`, `retest_confirmation`, `closure`, `finding_involvement` and `task_ownership`, but not change or delete them. It cannot delete a finding, an assessment or a system. Of an `audit_chain` it can only move the end, and of `security_event_start` only renew the seal.
- It can remove sessions, links and account events only through functions that check their age (`kept_since`), and an invitation only when it ended 12 months ago.

## Not stored, always calculated
Blocked, At risk, Late, Overdue, days short, progress and dashboard counts. Storing them would let them disagree with the facts.

## Locking
Closing or reopening a finding, finishing a task and archiving a project lock rows in this order: organization, project, task, assessment, finding. A finding that moves to another task locks both, in the order of their ids. Two findings are locked in the order of their numbers. The reminders touch tasks and findings in the same order. Changes to work lock the organization `for key share`; changes to roles, suspensions and teams lock it `for update`, so nobody saves a change after losing the right to. This stops a project being archived while a finding under it reopens.

The end of the audit chain is always the last lock. It is taken after everything else a transaction does, by `packages/database` itself, first the organization's chain and then the one of account events. So it cannot cause a deadlock, and others wait only for two short queries and the commit.

## Seals
Every event has a seal that covers the event and the seal before it. There is one chain for each organization, and one for account events. The code is `packages/database/src/seal.ts`.

- **Key:** HKDF-SHA-256 of `SECRET_KEY`, no salt, label `sentineldesk/audit-seal/1`, 32 bytes. `key_id` is the first 8 hex digits of HMAC(key, "key id").
- **Seal:** HMAC-SHA-256 of a JSON array without spaces: `[table, format, chain, number, later, after_break, seal before it or null, columns]`. The table is `audit_event` or `security_event`, the format is 1, the chain is the organization's id or an id of zeros, and seals are written in hex.
- **Columns:** an array with the text PostgreSQL gives for each, or null. `audit_event`: id, organization_id, at (seconds since 1970, with 6 decimals), actor_id, actor_name, action, record_type, record_id, changes, reason, request_id. `security_event`: id, at, user_id, kind, ip, request_id.
- **End of a chain:** HMAC-SHA-256 of `["end", format, chain, number, last seal]`. Without it, removing the last events would not show.
- **Start of the account events:** HMAC-SHA-256 of `["start", format, chain, number, last seal]`. `security_event_start` has it once old events were removed: `number` is the last one removed, and the next event must fit its seal. An event that is still there proves that the removed ones were the right ones, so the newest one always stays.
- **`later`:** the event is older than the seals. `pnpm audit:seal-old` sealed it once, and nothing proves what it said before.
- **`after_break`:** the end of the chain was wrong when this event was saved. Work goes on, but the check reports it from then on.

**A new `SECRET_KEY`** makes a new seal key. `OLD_SECRET_KEYS` holds the ones before it, only for checking.
- Seals stay as they are. `pnpm keys:take-over` checks the end of each chain with the replaced key and seals it with the new one. Only this command accepts an old key, because a person runs it. The API adds nothing to a chain that ends with another key than its own, and does not start.
- The check accepts a seal of an old key only when no newer key was used before it in the chain, and the end only with the key in use. The end also holds the last seal, so someone with the old key can neither add an event nor change one after the take-over.
- What stays possible: whoever had the old key and the database can have rewritten a chain up to the take-over.

**Removing old account events:** the database function `remove_old_security_events` takes the oldest ones only, each older than `kept_since('security_event')`. It needs the API's seal of the new beginning. Called without a right one, the check reports a problem.

## Indexes to start with
- `task (organization_id, project_id, status)` and `task (organization_id, owner_id, status)`
- `finding (organization_id, status, severity)` and `(organization_id, severity, due_on, number)`, the order of the list
- `finding` by `task_id`, `assessment_id` and `owner_id`, and unique by `number`, each within the organization
- `assessment (organization_id, starts_on, id)`
- `audit_event (organization_id, at)`, `(organization_id, actor_id, at)` and `(organization_id, record_type, record_id)`
- `session` and `one_time_token` by `expires_at`, and `invitation (organization_id, expires_at)`, for removing old ones
- `audit_seal` by `event_id`, and unique by `(organization_id, number)`
- `notification (organization_id, recipient_id, created_at, id)`, and the unread ones by recipient
- For the reminders: unfinished tasks by `ends_on` and open findings by `due_on`, each within the organization

## Seed data
The prototype's Halden Systems, plus a second organization so isolation can be tested by hand. Dates are relative to the day of seeding. Seeding refuses to run in production, and seeded passwords are random and printed once.
