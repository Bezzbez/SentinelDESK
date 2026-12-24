# Milestone 3: Audit viewer, notifications and dashboards

**Goal:** people see what changed and what needs them.

## Build
- Audit viewer with filters by person, record and date.
- In-app notifications: assigned to you, comment on your task, due soon, late. Read and unread.
- A home page for each role, led by "Needs attention today".
- Reminders that run on a schedule and never send twice.

## Done when
- Every dashboard number equals a direct database count in tests, for each role.
- A manager sees audit events only for their projects, and a member only their own.
- A notification never names a record its reader cannot open.
- "Late" changes at midnight in the organization's time zone.
- Running the reminder job twice sends one notification.

## Not in this milestone
Email notifications, findings.
