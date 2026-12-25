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
  SYSTEM ||--o{ FINDING : "is affected by"
  TASK |o--o{ FINDING : fixes
  FINDING ||--o{ RETEST : "is checked by"
```

## Accounts (Milestone 1, not tenant tables)
| Table | Main fields |
|---|---|
| `user` | email (unique, lower case), name, password_hash, status (active, suspended), is_platform_admin |
| `session` | token_hash (unique), user_id, last_used_at, expires_at, revoked_at, user agent |
| `one_time_token` | token_hash (unique), purpose, user_id, expires_at, used_at |
| `rate_limit` | key, points, expires_at |
| `security_event` | user_id (optional), kind, ip, request_id, at |

## Organizations (Milestone 1)
| Table | Main fields |
|---|---|
| `organization` | name, slug (unique), time_zone, status, activated_at (when the first person joined) |
| `membership` | user_id, role (admin, manager, member), status. Unique per person and organization |
| `invitation` | email, role, token_hash, invited_by, expires_at, accepted_at |
| `audit_event` | actor_id, actor_name, action, record_type, record_id, changes, reason, request_id, at |

## Work (Milestone 2)
| Table | Main fields |
|---|---|
| `team`, `team_member` | name; team and membership |
| `project` | name, slug, summary, lead_id, status, ends_on |
| `project_member`, `project_team` | who has access, directly or through a team |
| `task` | project_id, title, description, owner_id, status, priority, starts_on, ends_on, done_at |
| `comment` | task_id, author_id, body, edited_at, deleted_at |

## Notifications (Milestone 3)
| Table | Main fields |
|---|---|
| `notification` | recipient_id, kind (assigned, comment, due soon, late), task_id, actor_id, ends_on (reminders only), read_at |

## Security Lab (Milestone 4)
| Table | Main fields |
|---|---|
| `assessment` | name, scope, authorized_by, authorization_note, starts_on, ends_on, status |
| `assessment_participant` | assessment and membership |
| `system` | name, kind, environment |
| `finding` | number, assessment_id, system_id, task_id (optional), title, description, fix, severity, status, owner_id, due_on, asvs_ref, cycle, closing_retest_id |
| `finding_involvement` | finding_id, membership_id, cycle, role (owner, task owner, sent to retest) |
| `retest` | finding_id, cycle, tester_id, result, notes, evidence_url, severity_at_test, tested_at |
| `evidence_link` | finding_id, label, url or note, added_by |

## Notes
- **People references** such as owner, lead and tester point to `membership`, not `user`. An owner is therefore always in the same organization.
- **Finding numbers** count up per organization and are shown as `SD-106`.
- **Cycle** starts at 1 and rises each time a closed finding is reopened. R5 checks involvement in the current cycle.
- **Project addresses** (`slug`) are made from the first name and never change, so links keep working after a rename.
- **Deleted comments** keep their row and place, but the text is emptied.
- **Names** sort by the `und-x-icu` collation, so é comes next to e.
- **Names in audit rows** are copied, so history stays readable if someone is renamed.

## Rules the database enforces
- `starts_on <= ends_on` on tasks and assessments.
- A task has a `done_at` exactly when its status is done.
- A deleted comment has no text.
- A closed finding has either a `closing_retest_id` or a closure without a fix (D37 in `decisions.md`), never both.
- A passed retest with `severity_at_test` of critical or high must have an `evidence_url`.
- `evidence_url` starts with `https://`.
- One organization cannot reference another's rows (composite keys).
- The API's database user can insert and read `audit_event`, `security_event` and `retest`, but not change or delete them.

## Not stored, always calculated
Blocked, At risk, Late, days short, progress and dashboard counts. Storing them would let them disagree with the facts.

## Locking
Closing or reopening a finding, finishing a task and archiving a project lock rows in this order: organization, project, task, finding. Changes to work lock the organization `for key share`; changes to roles, suspensions and teams lock it `for update`, so nobody saves a change after losing the right to. This stops a project being archived while a finding under it reopens.

## Indexes to start with
- `task (organization_id, project_id, status)` and `task (organization_id, owner_id, status)`
- `finding (organization_id, status, severity)`, `finding (organization_id, task_id)` and unique `finding (organization_id, number)`
- `audit_event (organization_id, at)`, `(organization_id, actor_id, at)` and `(organization_id, record_type, record_id)`
- `notification (organization_id, recipient_id, created_at, id)`, and the unread ones by recipient

## Seed data
The prototype's Halden Systems, plus a second organization so isolation can be tested by hand. Dates are relative to the day of seeding. Seeding refuses to run in production, and seeded passwords are random and printed once.
