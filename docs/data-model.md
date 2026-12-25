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
| `user` | email (unique, lower case), name, password_hash, status (active, suspended), is_platform_admin |
| `session` | token_hash (unique), user_id, last_used_at, expires_at, revoked_at, user agent, email_proven_at (setup step only) |
| `one_time_token` | token_hash (unique), purpose (password reset, first app, email proof), user_id, expires_at, used_at |
| `rate_limit` | key, points, expires_at |
| `security_event` | user_id (optional), kind, ip, request_id, at |

## Organizations (Milestone 1)
| Table | Main fields |
|---|---|
| `organization` | name, slug (unique), time_zone, status, activated_at (when the first person joined), finding_count (how many findings there are) |
| `membership` | user_id, role (admin, manager, member), status, left_at. Unique per person and organization |
| `invitation` | email, role, token_hash, invited_by, expires_at, accepted_at |
| `audit_event` | actor_id, actor_name, action, record_type, record_id, changes, reason, request_id, at |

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
| `notification` | recipient_id, kind (four about tasks, seven about findings), task_id or finding_id, actor_id, ends_on (reminders only: the end or due date), read_at |

## Security Lab (Milestone 4)
| Table | Main fields |
|---|---|
| `assessment` | name, scope, authorized_by, authorization_note, starts_on, ends_on, status |
| `assessment_participant` | assessment and membership |
| `system` | name, kind, environment |
| `assessment_system` | assessment and system: what is in scope |
| `finding` | number, assessment_id, system_id, task_id (optional), task_ends_on, title, description, fix, severity, status, owner_id, due_on, asvs_ref, cycle, closing_retest_id, closing_closure_id |
| `finding_involvement` | finding_id, membership_id, cycle, role (owner, task owner, sent to retest) |
| `retest` | finding_id, cycle, tester_id, result, notes, evidence_url, severity_at_test, at |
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
- **Names** sort by the `und-x-icu` collation, so é comes next to e.
- **Names in audit rows** are copied, so history stays readable if someone is renamed.

## Rules the database enforces
- `starts_on <= ends_on` on tasks and assessments.
- A finding has a `task_ends_on` exactly when it has a task.
- A finding's system is in the scope of its assessment (`assessment_system`).
- A task has a `done_at` exactly when its status is done.
- A deleted comment has no text.
- A closed finding has either a `closing_retest_id` or a `closing_closure_id` (D37 in `decisions.md`), never both. One that is not closed has neither. Both must belong to the same finding and its present cycle, and the retest must have passed.
- A closure has a `duplicate_of_id` exactly when it is a duplicate, never its own finding, and a `review_on` exactly when it is an accepted risk.
- A passed retest with `severity_at_test` of critical or high must have an `evidence_url`.
- `retest.evidence_url` and `evidence_link.url` start with `https://`. Evidence without a link has a note.
- A notification is about exactly one task or one finding.
- A trigger adds the owner of a task to `task_ownership` whenever a task gets one.
- A reminder has a date and no sender, and comes once for each person, kind, date, and task or finding.
- The time of a retest and of a closure comes from the database's clock.
- One organization cannot reference another's rows (composite keys).
- The API's database user can insert and read `audit_event`, `security_event`, `retest`, `closure`, `finding_involvement` and `task_ownership`, but not change or delete them. It cannot delete a finding, an assessment or a system.

## Not stored, always calculated
Blocked, At risk, Late, Overdue, days short, progress and dashboard counts. Storing them would let them disagree with the facts.

## Locking
Closing or reopening a finding, finishing a task and archiving a project lock rows in this order: organization, project, task, assessment, finding. A finding that moves to another task locks both, in the order of their ids. Two findings are locked in the order of their numbers. The reminders touch tasks and findings in the same order. Changes to work lock the organization `for key share`; changes to roles, suspensions and teams lock it `for update`, so nobody saves a change after losing the right to. This stops a project being archived while a finding under it reopens.

## Indexes to start with
- `task (organization_id, project_id, status)` and `task (organization_id, owner_id, status)`
- `finding (organization_id, status, severity)` and `(organization_id, severity, due_on, number)`, the order of the list
- `finding` by `task_id`, `assessment_id` and `owner_id`, and unique by `number`, each within the organization
- `assessment (organization_id, starts_on, id)`
- `audit_event (organization_id, at)`, `(organization_id, actor_id, at)` and `(organization_id, record_type, record_id)`
- `notification (organization_id, recipient_id, created_at, id)`, and the unread ones by recipient
- For the reminders: unfinished tasks by `ends_on` and open findings by `due_on`, each within the organization

## Seed data
The prototype's Halden Systems, plus a second organization so isolation can be tested by hand. Dates are relative to the day of seeding. Seeding refuses to run in production, and seeded passwords are random and printed once.
