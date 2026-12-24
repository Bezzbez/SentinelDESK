# Milestone 2: Projects, teams and tasks

**Goal:** a team can plan and finish work.

## Build
- Teams and team members. Projects with members, lead, status and archive.
- Tasks with owner, priority, start and end dates; list, board and project timeline.
- Comments, task history, search and filters.
- Forms to create projects and tasks, and to add people.
- The project page, matching the prototype, without the findings parts.

## Done when
- A manager creates a project and assigns a task, and its owner moves it to Done.
- A member who sees a task but does not own it gets 403 when changing its status.
- A member outside the project gets 404 for it and its tasks.
- Skipping a status, or an end date before the start date, is refused.
- Saving with an old version gets 409 and loses nobody's work.
- Every change appears in the audit trail with the right person.
- Playwright covers the first point at 1366 and 390 wide.

## Not in this milestone
Findings, notifications, dashboards.
