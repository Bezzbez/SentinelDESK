# Milestone 4: Security Lab

**Goal:** the reason SentinelDesk exists. Findings and tasks are linked, and closing one is honest.

## Before starting
Q3 is answered: D37 in `docs/decisions.md`.

## Build
- Assessments with scope, authorization and participants. Systems. Findings.
- "Plan the fix", retests, evidence links, reopening.
- Rules R1 to R10, all in `src/modules/links`.
- Date conflicts on the command center, project, timeline, findings list and map.
- The map: project, task, finding, system. An outline on phones.
- A printable assessment report made only from recorded data.
- Notifications for findings and retests.

## Done when
The API, called directly:
- refuses to close a finding without a passed retest;
- refuses the owner, a past owner in this cycle, the task's owner and whoever sent it to retest;
- rejects a request that contains a tester;
- refuses to pass Critical or High without an `https` evidence link;
- refuses to finish a task with an open finding;
- reopens the task when its finding reopens;
- refuses an extension or lower severity without a manager and a reason.

And:
- Closing the last critical finding unblocks its project and moves the top alert on.
- The three sample date conflicts appear and clear when fixed either way.
- The report's numbers equal the database.
- Playwright repeats the SD-106 journey from the prototype.

## Not in this milestone
Scanning, file uploads.
