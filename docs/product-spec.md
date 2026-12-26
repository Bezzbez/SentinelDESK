# Product spec

## What it is
SentinelDesk connects the work a team plans with the security problems it has to fix. A project tool does not know that a task closes a critical finding. A security tool does not know that the task ends two weeks after the finding is due. SentinelDesk knows both.

**For:** software teams of about 5 to 100 people who test their own systems and must show that problems were fixed.

**It is not** a vulnerability scanner, an attack-monitoring tool or a chat app. It never sends traffic to a target.

## Words
| Word | Meaning |
|---|---|
| Organization | One customer. All data belongs to exactly one. |
| Project | Work with a lead, members, tasks and an end date. |
| Task | One piece of work with an owner, a start date and an end date. |
| Assessment | An authorized security test with a written scope and participants. |
| System | Something an assessment tests, such as an API. The prototype also calls it a target. |
| Finding | A security problem found in a system. |
| Retest | A recorded check of whether a fix worked. |

## Core rules
These are the product. The API enforces every one of them.

**R1. Findings and tasks are linked.** An open finding points to at most one task, the one that fixes it. A task can fix several findings.

**R2. A critical finding blocks its project.** While a linked critical finding is open, the project cannot be completed or archived. Archiving needs every linked finding closed.

**R3. A task waits for its findings.** It cannot be marked done while a finding it fixes is open. Passing the retest offers to finish the task. Reopening a finding reopens its task.

**R4. Closing needs a passed retest.** A retest has a result and a description of what was tested. The tester is the signed-in person, taken from the session.

**R5. Nobody retests their own fix.** Excluded: the finding's owner, the owner of the linked task, whoever sent it to retest, and anyone who held one of those roles since the finding was last opened. When a finding is linked to a task, everyone who ever owned that task counts. This stops a reassignment being used as a way round the rule.

**R6. Critical and High need evidence.** A retest cannot pass without an evidence link. For other severities it is optional.

**R7. A failed retest reopens the work.** The finding returns to In progress. The retest record stays.

**R8. Date conflicts are flagged.** A conflict exists when an open finding is due before its unfinished task ends. A manager moves the task or extends the finding. An extension needs a reason.

**R9. Unplanned findings stay visible.** An open finding with no task appears under "Needs attention" if it is Critical or High, and is marked "No task yet" everywhere else.

**R10. No quiet shortcuts.** Lowering a severity, extending a due date and moving a finding to another task each need a manager and a reason, and are audited. A finding's owner cannot lower its severity, and only an admin can lower it from Critical. An open critical finding can move to another task but cannot be unlinked. Findings are never deleted.

**R11. Critical needs a second person.** A critical finding that passed its retest stays open until an admin or manager confirms it. That person had no part in the fix and did not test it since the finding was last opened. They see what was tested, then close the finding or send it back to work with a reason. This also holds when the finding was critical at any time since it was last opened, so lowering it first is no way around the second person.

## Status flows
- **Task:** To do → In progress → In review → Done. One step back is allowed. Done can be reopened.
- **Finding:** Open → In progress → Retest → Closed. Retest → In progress when it fails, or when a critical one is not confirmed. Closed → Open when it returns.
- **Project:** Active → Completed → Archived. Archived can be restored.
- **Assessment:** Draft → Active → Completed. Findings can be added only while Active.

A finding can also close without a fix: as a false alarm, a duplicate or an accepted risk (D37 in `decisions.md`).

## Labels worked out by the API
| Label | Rule |
|---|---|
| Blocked | The project has an open critical finding. |
| At risk | Not blocked, and it has a late task or a date conflict. |
| Late | An unfinished task whose end date has passed in the organization's time zone. |
| Overdue | An open finding whose due date has passed in the organization's time zone. |
| Days short | Task end date minus finding due date, while there is a date conflict (R8). |

## Reminders
Each comes once for each date, by the organization's time zone, and is looked for every minute.

| Who | Early | Late |
|---|---|---|
| Owner of an unfinished task in an active project | two days before its end date | the day after it |
| Owner of an open finding | three days before its due date | the day after it |

A finding still reminds after the project that fixes it has ended, because a problem does not wait for a project.

## Needs attention today
Shown in this order, each item once: critical findings; late tasks, with their most severe open finding; High findings with no task; findings waiting for a retest; accepted risks whose review date has come. Date conflicts have their own panel. A person sees only items they have access to.

## Modules
| Module | Milestone |
|---|---|
| Accounts, organizations, members, roles | 1 |
| Projects, teams, tasks, comments, history | 2 |
| Audit viewer, notifications, dashboards | 3 |
| Assessments, findings, retests, map, reports | 4 |
| Landing page, 3D, motion | 5 |
| Hardening and release | 6 |

## Not in version 1
File uploads, single sign-on, real-time updates, a public API, billing, mobile apps, automated scanning.
