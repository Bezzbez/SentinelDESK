# Decisions

Newest last. To change one, add a new entry that replaces it.

## Open questions for the project owner
**Q4. License and hosting.**
*Needed before:* Milestone 6.

## Decided
**D1. ADMIN runs one organization.** A separate platform-admin flag manages organizations but cannot read their data. *Why:* the person who runs the service should not see customers' vulnerabilities.

**D2. One person can join several organizations,** with one role in each.

**D3. Modular monolith** with Next.js, Express and PostgreSQL. *Why:* one team and one database; the API stays a separate security boundary.

**D4. Sessions in PostgreSQL,** not Redis or signed tokens. *Why:* revoking is immediate and there is one less service.

**D5. One origin.** Next.js proxies `/api`. *Why:* strict cookies and no CORS.

**D6. Three isolation layers:** scoped client, row-level security, composite keys. *Why:* one forgotten filter must not leak another customer's findings. *Cost:* tenant queries run inside a transaction. Milestone 1 proves this first.

**D7. Evidence is links and notes.** No uploads in version 1. *Why:* files bring scanning, storage and download risks.

**D8. Retest rules are strict (R4 to R7).** *Consequence:* a one-person organization cannot close findings.

**D9. Notifications refresh by polling.**

**D10. Security target is ASVS 5.0 Level 2,** reporting only what was verified.

**D11. React Bits, Lenis, GSAP and 3D stay on the landing page.** React Bits is MIT with the Commons Clause, so its notice stays. GSAP uses its own no-charge license.

**D12. Private GitHub repository** as the backup, made public only on approval. Not created yet: it needs the GitHub CLI and the owner's sign-in.

**D13. Pinned versions.** Checked on the npm registry on 24 December 2026.

| Package | Version | Note |
|---|---|---|
| pnpm | 12.30.1 | Installed |
| TypeScript | 6.0.3 | Not 7.1: `typescript-eslint` and Next's lint rules support only versions below 6.1 |
| Prisma and its client | 7.10.1 | Not 8.0: the matching client's latest release is still 7.10.1 |
| Next.js | 16.5.3 | |
| React | 19.3.1 | React Three Fiber needs a version below 19.4 |
| Express | 5.3.0 | |
| Zod | 4.6.7 | |
| Tailwind | 4.3.5 | |
| Vitest, Playwright | 5.1.2, 1.66.1 | |

Milestone 1 confirms that they build together before anything is built on them.

**D14. A second sign-in factor is required for everyone** (was Q1, approved 24 December 2026). Authenticator-app codes with one-time recovery codes. *Why:* ASVS 5.0 Level 2 requires it (V6.3.3).

**D15. Sign-up is by invitation only** (was Q2, approved 24 December 2026). A setting can open registration later, which then creates a new organization with that person as its admin.

**D16. "Last sign-in" is per person, not per organization.** Sessions are shared, so an admin may see that someone was active while they worked in another organization. It never says where. *Why:* one sign-in serves all of a person's organizations.

**D17. Members do not see suspended people** in the lists of members, teams and project members. Admins and managers do, with their status. A suspended project lead or task owner stays visible to everyone who sees the project, marked, because their work still needs someone (D27).

**D18. Platform admins get an Organizations page in Milestone 1.** They can create, suspend and restore organizations, and send the first admin's invitation again only until someone joins. *Why:* an expired first invitation would leave an organization stuck, but inviting an admin later would let a platform admin into a customer's data.

**D19. The strict `__Host-` cookie stays, also on localhost.** Tested on 24 December 2026: Edge 159 and Firefox 162 accept it on `http://localhost`, and Chrome 137 (May 2025) does not. *Consequence:* working on the app locally needs an up-to-date browser. Real sites use HTTPS, where this difference does not apply.

**D20. New packages wait a day.** pnpm refuses any package version published less than 24 hours ago, because that is when a tampered release is least likely to have been noticed.

**D21. Wrong passwords never lock an account.** They are limited per address, and the owner is warned by email after 30 in a day. *Why:* a lock would let any stranger keep someone out.

**D22. Two known differences from ASVS Level 2.** Authenticator codes are accepted one step (30 seconds) early or late, although V6.5.5 allows 30 seconds in total, because phone clocks drift; each code still works only once. An invitation link's token stays in the tab's session storage for up to 15 minutes, although V14.3.3 allows only session tokens there, so that it survives signing in. Both are reviewed again in Milestone 6.

**D23. Only the database owner can create platform admins.** The API's database user is refused by a trigger, so `pnpm admin:create` needs `DATABASE_OWNER_URL`. *Why:* a mistake in the API can then never grant this.

**D24. Fixed versions of two packages inside Prisma's tools.** `effect` and `mysql2` had published security problems. The overrides in `pnpm-workspace.yaml` go away when Prisma updates.

**D25. How projects end and return.** Active → Completed → Archived, and either one can go back to Active. A project may be completed with unfinished tasks, because some work is dropped, but the screen says how many. Nothing inside a project that is not active can change. *Exception:* deleting a team or changing its people applies everywhere, also to projects that have ended. A deleted team is recorded in the history of each project it could see.

**D26. A manager changes only the teams they belong to.** Admins change all teams. *Why:* a team gives access to its projects. A manager who could edit any team could add themself to one and see projects that are hidden from them.

**D27. Losing access leaves tasks where they are.** A task keeps its owner when that person is suspended or leaves the project, and is marked so a manager can reassign it. *Why:* silently moving or blocking work would hide the problem.

**D28. Task flow in detail.** One step forward or back; Done goes back to In progress. A task's owner may finish it themself. Deleted comments are emptied, and the task's history keeps only the fact that one was deleted.

**D29. At most 200 teams, with 200 people each.** *Why:* the list of teams comes in one answer. Without a limit, one manager could make it too large to load for everyone.

**D30. History keeps names and ids.** Audit events store the names as they were, and the ids of the people and teams next to them. A task's history also shows when someone has another name today. *Why:* anyone can change their own name, so a name alone could point to the wrong person, and audit rows can never be corrected.

**D31. Reminders go to a task's owner, once.** "Due soon" comes two days before the end date and "late" the day after it, by the organization's own time zone. A new end date or a new owner starts again. The API looks for them every 10 minutes, and a unique key in the database makes a second reminder impossible, also with two API processes. They are sent 1,000 at a time, so that a large amount cannot run into the time limit and be lost. *Why:* no extra service to run, and managers see late tasks on their home page.

**D32. Notifications hold no text.** They point to a task, and its title is read when someone opens the list. A notification about a task its reader can no longer see is left out, also from the number, and so is a reminder about a task that someone else owns now. More comments by the same person on one task add nothing until the first is read, so nobody can flood someone's list. They are removed after 90 days, except the reminder of a task's present end date, which stops the same one from being sent again. Marking one as read is not in the audit trail, because it changes nobody's work.

**D33. What the audit trail shows.** Managers see the events of projects they can see now, and tasks in them, but not their other actions. Members see what they did themselves. A record is named, and its changes are shown, only if the reader can open it now. Days are counted in the organization's time zone.

**D34. The home page comes first.** It opens after signing in and starts with "Needs attention today". For members that is their own late tasks; for managers and admins, all late tasks they can see. Each number opens the list it counts, except "at risk": the projects page marks those projects but has no filter for them.

**D35. Two small additions to Milestone 3.** The projects page has an "At risk" list, so every number on the home page now opens its list (changes the end of D34). An open notifications list says when something new arrived and shows it on request. *Why on request:* rows that move by themselves are easy to click by mistake, and loading the list on a timer would keep a forgotten session open (T29).

**D36. The sign-in pages move, with CSS only.** The picture drifts, its core glows and light runs along its lines. There is a pause button, and nothing moves with reduced motion. *Why CSS:* the form works before any of it starts, and it needs no new library. The 3D landing page stays in Milestone 5.

**D37. Closed without a fix.** Answers Q3. A false alarm, a duplicate or an accepted risk closes a finding with a reason, recorded by a manager or admin who has not owned it since it was last opened. For Critical, only an admin can. A duplicate names the other finding, and an accepted risk has a review date. *Why:* otherwise teams would record a retest that never happened.
