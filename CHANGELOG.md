# Release notes

## 1.0.0, not released yet

The first version. It is published only when the project owner approves it.

### What it does

- **Projects and tasks:** teams, access for each project, a list, a board with dragging, a timeline and comments.
- **Security findings:** each finding is linked to the task that fixes it and the system it affects. A map shows how they belong together. Dates that don't fit are pointed out.
- **Closing a finding:** someone who had no part in the fix tests it again. A critical finding also needs an admin or manager who had no part in either.
- **Assessments:** authorized tests with their scope, people and dates, and a report to print. The app never scans anything itself.
- **Command center:** what needs attention today, with reminders for tasks and findings, and how many findings were opened and closed each week.
- **Search:** Ctrl+K on every page finds findings by number, and tasks, projects, assessments, systems and people by name.
- **Audit trail:** every change is recorded and sealed. A command finds the first record that was changed or removed.
- **Lists:** filters and sorting that can be shared as a link, and CSV files of what is shown.
- **Keys and old records:** `SECRET_KEY` can be replaced while people work. Security events, ended sessions, used links and ended invitations are removed after a fixed time (`docs/security-records.md`).
- **First page:** it arrives with its data, also on a slow connection.
- **Accounts:** invitation only, with an authenticator app for everyone. People can change their email address, password and authenticator app, and leave an organization, by themselves.
- **Several organizations:** the data of each one is kept apart by the API and again by the database.

### Before updating a database from development

1. Make a backup.
2. Run `pnpm db:migrate`.
3. Run `pnpm audit:seal-old` once, so that older audit events are sealed too.
4. Run `pnpm keys:renew` once, so that every authenticator secret names its key.

### Known limits

See "Known limits" in `docs/threat-model.md`, and `docs/audit/README.md` for what the frontend audit found and what was left for later.
