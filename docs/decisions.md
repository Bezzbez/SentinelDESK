# Decisions

Newest last. To change one, add a new entry that replaces it.

## Open questions for the project owner
**Q4. Hosting.** On 25 December 2026 the owner decided not to host the app for now: first they look for a company to propose it to. The license is decided in D103.
*Needed before:* the app goes online.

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

**D36. The sign-in pages move, with CSS only.** The picture drifts, its core glows and light runs along its lines. There is a pause button, and nothing moves with reduced motion. *Why CSS:* the form works before any of it starts, and it needs no new library. The 3D landing page stays in Milestone 5. *Changed on 26 December 2026:* only whole elements turn, move and fade, never parts of an SVG, so the graphics chip does the work and the processor stays free. Up to 47.5rem the running lights and the stars were left out until D102.

**D37. Closed without a fix.** Answers Q3. A false alarm, a duplicate or an accepted risk closes a finding with a reason, recorded by a manager or admin who has not owned it since it was last opened. For Critical, only an admin can. A duplicate names the other finding, and an accepted risk has a review date. *Why:* otherwise teams would record a retest that never happened.

**D38. A finding is where two groups meet, and each sees its own side.** Admins see every finding. Others see one if they take part in its assessment, own it, or can see the project of the task that fixes it. The assessment's name is left out for people who do not take part, and the task is left out for people who cannot see its project: they read that the fix is planned, but not where. The history leaves out the same names. Any active member can be made the owner, which lets them see the finding. *Why:* testers and developers need the same finding, but not each other's work.

**D39. Who sees evidence.** Admins, participants, the owner, and managers who see the linked project. Other project members see that a retest passed or failed and its notes, but not its link. Labels and links are never written to the logs, the history or the audit trail, which only say that evidence was added or removed. *Why:* evidence often shows how to repeat an attack, and more people read the history than the evidence.

**D40. A finding keeps a copy of its task's end date.** `finding.task_ends_on` is part of the foreign key to the task, so PostgreSQL changes it whenever the task's date changes and refuses any other value. A date conflict exists while the finding is open, its task is unfinished, the project is active, and the task ends after the finding is due. *Why:* conflicts are counted, filtered and listed on many pages, and this keeps it one simple comparison that cannot go stale.

**D41. R5 in detail.** Whoever owned the finding, owned a task linked to it or sent it to retest since it was last opened is written down, and those rows can never be changed or removed. Reopening after a passed retest starts again with the present owners, so an earlier owner may test the next fix. Reopening after closing without a fix keeps everyone who was involved, because nobody has tested anything yet. *Known limit:* someone who handed the task over before the finding was linked to it is not remembered. The tester must also be a participant, or a manager or admin who can see the finding. Sending to retest tells the participants who had no part in the fix, or the admins when there are none.

**D42. Finishing the task together with the retest.** Only a manager or admin who sees the project can do it, and only when the task has no other open finding. It marks the task as done from any status, because the retest proves more than the steps in between. If the finding returns, the task goes back to In progress. When the project has ended, reopening the finding is refused until a manager reopens the project, and the message does not name it.

**D43. What cannot be linked.** A finding cannot move to a task that is done, to a project that has ended, or to one the person cannot see. It also cannot leave a project that has ended, or become Critical in one, until a manager reopens that project. Everything else about the finding still goes on there, retests included, as an exception to D25: a problem does not wait for a project. Someone who cannot see the project that plans a fix cannot take the finding out of it. Taking a finding out of its task, like moving it, needs a reason. A finding may be sent to retest without any task: small fixes do not need one.

**D44. Assessments go one way.** Draft → Active → Completed, never back. Starting needs a written scope, the name of whoever authorized it and at least one system, and an active one keeps all three. Findings are added only while it is active and only for its systems, and a system with findings stays in it. After completion only the participants can change; its findings can still be fixed and retested. The creator takes part. The audit trail keeps the old and the new text of the scope and the authorization. *Why:* the scope says what may be attacked, so nobody should be able to change it unseen.

**D45. Systems belong to the organization.** Admins and managers add and edit them. Members read a system's name only on assessments and findings they can see. There is no delete, because findings point to them. An address is not asked for, since the app never contacts a system.

**D46. Closing without a fix, in detail** (adds to D37). A duplicate must point to another finding that the person can see and that is not closed as a duplicate itself. The review date of an accepted risk must be after today and within a year. Two findings cannot close each other, also not at the same moment. From that day the finding appears last under "Needs attention today". It stays closed until someone reopens it.

**D47. The home page with findings** (adds to D34). "Needs attention today" follows the order in `product-spec.md` and shows at most 10 things, each once. Members see their own late tasks and the findings they can see. Date conflicts have a panel of their own.

**D48. Managers' audit trail includes the findings and assessments they can see** (adds to D33). Changes to systems are shown to admins only.

**D49. The report is made when it is opened.** It counts the recorded findings of one assessment and stores nothing. Admins and managers who take part can open it, evidence included. A project its reader cannot see is left out. Printing it, or saving a PDF, is the browser's own print function. *Why:* a stored report could disagree with the records, and a PDF library would be one more package to trust.

**D50. Limits of the Security Lab.** 500 findings in an assessment, 50 pieces of evidence on a finding and 2,000 in an assessment, 100 failed retests of a finding, 500 systems in an organization, and 100 open findings on the map. *Why:* a report, a finding and the list of systems each arrive in one answer.

**D51. Two known limits of findings.** Numbers count up for the whole organization, so a gap tells a person that a finding exists which they cannot see, but nothing about it. There are no reminders about a finding's due date yet: an overdue one is marked, and the reminders of D31 cover the task that fixes it.

**D52. Only an admin lowers a finding from Critical** (was Q5, approved 25 December 2026, changes R10). *Why:* a manager alone could lower a critical finding and then close it without a fix, or pass its retest without evidence. Managers still extend its due date with a reason.

**D53. The landing page is complete before anything moves.** "/" shows it to visitors without a session cookie and sends everyone else to their work, as before. The server sends all text, and the picture of the hall stands behind it. The 3D scene is downloaded when the browser is idle, and only with WebGL 2 on a real graphics chip, without reduced motion or data saving, not on a "2g" network, and with more than 2 GB of memory and 2 processor threads where the browser tells. The scene measures itself, draws fewer pixels when it is slow, and gives way to the picture when that does not help. It stops while it is off screen. *Why:* signing in must never wait for decoration. *Changed on 26 December 2026:* "3g" no longer holds the scene back. Browsers guess it, and a new Edge often said it for a server on the same computer, sometimes for the whole visit; then the picture stayed. The scene is about 204 KB and is loaded after the page.

**D54. The hexagon tells the story.** While someone scrolls it opens at the finding that blocks a project and closes at the retest. The examples are fixed, use no dates that could grow old, and are labelled as sample data. The list of refusals names only rules that the API enforces.

**D55. React Bits code is adapted, not copied whole.** The originals set styles in the server's HTML, which our Content Security Policy blocks, and one hides its text until a script runs. Ours keep the look and the license notice. `@react-three/drei` and `@gsap/react` were not needed.

**D56. Work pages show the glass icons of the prototype** (25 December 2026, changes D11 for how work pages look). The review of the prototype asked for a calmer background, and "no 3D on work pages" went further than that: it also took away the icons that made the command center and the map recognizable. They are back as drawings, without a 3D library and without the background image. *Why drawings:* they are sharp at every size, cost almost nothing to load, and work without a graphics chip.

**D57. Work pages move only what the graphics chip can move** (25 December 2026). Movement on work pages uses transforms and opacity. The glow of an icon is a gradient, not a blur filter, and the lights on the map are animated by the browser and not by the page. *Why:* measured on the map with 100 findings and a processor slowed to a sixth, 21 frames a second reached the screen before and 143 after. *Also:* pages change with React's own `ViewTransition`, so no library was added. The Back button and older browsers show the new page at once. A link loads its page's data when someone points at it, because only a page that opens complete can glide.

**D58. A second person confirms that a critical finding is fixed** (was Q5, approved 25 December 2026, adds R11). After a passed retest the finding keeps the status "Retest" and is marked "To confirm". An admin or manager who sees it, had no part in the fix and recorded no retest since it was last opened, confirms it or sends it back with a reason. Only the step that closes the finding can finish its task. Participants with one of those roles are asked first, and the admins when there is none. *In detail:* once asked for, it stays needed when the severity is lowered meanwhile. Whoever recorded an earlier, failed retest had a part in the test too. Closing without a fix keeps its own rule (D37). Findings that closed before this stay closed.

**D59. Every owner a task ever had counts** (25 December 2026, changes D41). When a finding is linked to a task, everyone who ever owned that task is written down as involved, also those who gave it away before. The database keeps that list itself, so no way to change an owner can forget it. For existing tasks it was filled from the audit trail.

**D60. Numbers and addresses that say nothing** (25 December 2026, replaces the first limit of D51). A finding gets a random number of at least four digits, and every project address ends in four random characters. *Why:* a gap or an `acme-2` told people that something hidden exists. *Cost:* numbers no longer show which finding is newer. What existed keeps its number and address.

**D61. Leaving an organization** (25 December 2026). Anyone can leave, except the last active admin. Projects they lead, unfinished tasks and open findings get a new owner first. Their row stays with the time they left, so the history keeps their name. Nobody can restore them: only an invitation they accept brings them back.

**D62. The first authenticator app needs the email address too** (25 December 2026, adds to D14). A password alone no longer finishes an account. The person opens an emailed link in the same browser, unless that browser has just used an invitation or a reset link.

**D63. An invitation names the admins** (25 December 2026). Before joining, a person sees the names and email addresses of the active admins, or that there is none yet. *Why:* it shows who can see what they write. Lists of people and organizations load in pages and can be searched.

**D64. The audit trail is sealed** (25 December 2026). Each event gets an HMAC over itself and the seal before it. The key is made from `SECRET_KEY` and is never in the database. PostgreSQL refuses an event without a seal from the API. `pnpm audit:verify` checks everything and names the first event that was changed or removed. `pnpm audit:seal-old` seals what existed before, once. *Cost:* events of one organization are saved one after another.

**D65. Reminders for findings** (25 December 2026, replaces the second limit of D51). The owner of an open finding is told three days before it is due and the day after. It also comes while the finding waits for a retest and when its project has ended, because the problem is still there. Reminders are looked for every minute.

**D66. Cards on the board can be dragged** (25 December 2026). With a mouse, or with a finger after a short press. Columns that the rules allow show an arrow, the others a "no" sign. The menu stays, for the keyboard and for screen readers. *Why own code:* the animation library knows no long press, and its part for dragging would make the board a larger download.

**D67. The command center has the side column of the prototype** (25 December 2026, changes D34 and D47). The menu calls the page "Command center", on phones "Home" because the space is short. Next to the list are the progress of up to five active projects with those in trouble first, the open findings as one bar, and the four newest events that the person may read in the audit trail. Dates that don't fit are also drawn as bars on one scale.

**D68. The frontend audit is fixed, except for new features and taste** (25 December 2026). `docs/audit/README.md` lists each issue. Choices made on the way: a table changes its shape by the room it has and not by the window; dates that a reader chose, filters and searches live in the address of the page; nothing irreversible is chosen in advance; a page that breaks keeps the menu and reports only the kind of error, the page pattern and the place in the script (`POST /problems`). `eslint-plugin-react-hooks` was added. `eslint-plugin-jsx-a11y` was not, because it does not support our ESLint yet.

**D69. Changing how you sign in needs the password and a code** (25 December 2026). This covers a new email address, a new authenticator app and new recovery codes. A recovery code also counts. A new address starts to work only after the link sent there is opened by the same person; the old address is told, and links it received stop working. The old app works until the new one has shown a right code. Both changes end every other session. *Why:* someone at an open computer who knows the password must not be able to take the account.

**D70. A lost app and lost recovery codes** (25 December 2026). Whoever runs the server can remove the app with `pnpm account:remove-app`, after making sure who asks. The person then needs their password and a link from their email to add a new one. *Why not a button for admins:* an account belongs to a person who may be in several organizations.

**D71. Typed text outlives a session** (25 December 2026). When a session ends while a form is filled in, a dialog covers the page and asks to sign in again in another tab. If someone else signs in there, the page is emptied. *Cost:* what was on the screen stays behind the dialog until then, which ASVS V14.3.1 does not want.

**D72. Two teams cannot have the same name** (25 December 2026), in any capitals. *Why:* a team decides who sees a project, and people pick it by its name. Pairs that existed before stay.

**D73. One server, and only HTTPS is reachable** (25 December 2026, the owner can change it with Q4). Caddy, the web app, the API and PostgreSQL run as containers on the server's own network and listen on 127.0.0.1, except Caddy. *Why:* nothing between them crosses a network, so the API needs no certificates of its own. *Cost:* one server, and an update stops the app for some seconds.

**D74. Sorting is part of the address, and never tells about hidden things** (25 December 2026). Lists are sorted only by what their rows show. Every order ends with a unique column, and the link to the next page holds the values of the last row, so nothing is skipped or shown twice while others work. Whoever has no last sign-in to show comes last both ways, and suspended people count as that.

**D75. Lists can be downloaded as CSV** (25 December 2026). Everyone gets what the page shows them; the audit trail is for admins only. Evidence, descriptions and what people wrote about retests are never in a file. It is read in one moment and finished before it is sent, with at most 10,000 rows. Downloads of findings and of the audit trail are written down in the audit trail with their number of rows, those of tasks are not. An apostrophe goes in front of anything that a spreadsheet would run as a formula.

**D76. One search for everything** (25 December 2026). It shows at most five of each kind and says that there are more, but not how many. The number of a hidden finding gets the answer of one that does not exist. People are found by name, not by email address. What someone looks for is never logged. The key "/" opens it too and can be switched off, because voice control and shaky hands press single keys by mistake (WCAG 2.1.4).

**D77. The trend counts only what is recorded** (25 December 2026). Findings opened and closed in each of the last 12 weeks, of those the reader can see. One that waits for a second person is not closed yet, and a reopened one counts again. In the first four weeks of an organization there is a sentence and no chart, and below three closed findings no median. *Cost:* the sample data shows no chart, because it is new.

**D78. `SECRET_KEY` can be replaced** (25 December 2026). `OLD_SECRET_KEYS` holds the keys that were replaced, only for reading and checking. Everything encrypted names its key. The audit trail goes on with a new key only after a person ran `pnpm keys:take-over`: an API that did it by itself would also accept a trail from someone who stole the old key. Then `pnpm keys:renew` encrypts the authenticator secrets again, and `pnpm keys:status` says what still needs the old key. *Cost:* changes fail for about a minute, until the API starts again. Whoever had the old key and could write to the database may have rewritten everything up to that moment, so compare with an older backup.

**D79. How long things are kept** (25 December 2026, the owner can change it). Security events and ended invitations 12 months; ended sessions and used links 30 days; the audit trail of an organization as long as the organization. The times are in one database function, and the API's own user cannot remove anything younger. Before old security events go, their seals are checked, and the new beginning is sealed. *Why:* old network addresses only help whoever steals the database.

**D80. A waiting invitation is in a cookie** (25 December 2026). Someone who has to sign in first finds the invitation again through a cookie that no script can read, for 30 minutes. Joining needs their full session and the number of the invitation that was shown.

**D81. Names from outside are only looked up, never trusted** (25 December 2026). They are searched in a `Map`, in a list of known values or with `Object.hasOwn`, so that a name such as `constructor` means nothing special.

**D82. The first page brings its data** (25 December 2026). The web server asks the API with the visitor's own session cookie and network address, keeps nothing, and sends the page complete. When in doubt (no session, an unfinished one, or two seconds without an answer) the browser asks by itself, as before. *Why:* waiting for the code, the session and the data one after the other took over three seconds on a slow connection. The API still decides everything.

**D83. The 3D hall starts in small steps, after its picture** (25 December 2026). React Three Fiber stays. *Why:* it looks the same, and the page no longer stands still while it starts. Plain three.js would save some script, but that replaces a library, so the owner decides.

**D84. One logo: the hexagon with "SentinelDesk"** (25 December 2026, the owner can change it). *Why:* the brand changed at the moment of signing in.

**D85. Paper behind every page** (26 December 2026, asked for by the owner). A dark paper, not a light one, because the whole design is dark. It is one still layer behind the page. *Why a file and not a filter:* the browser draws a small repeated picture once, and the Content Security Policy allows only pictures from our own address.

**D86. Small motion from the owner's screenshots** (26 December 2026). Taken over: menus from their button, the search from its button, the gliding tab, grey rows while loading, stacked messages, the closing gap, rolling numbers, the drawn check, people who open like a fan, and a card that tilts while it is dragged. Left out: magnetic buttons, liquid shapes, scrambled text, carousels and a wipe between themes, because they take attention and say nothing. No new library was needed.

**D87. The command center says everything once** (26 December 2026, changes D67). The projects are one box, a finding whose dates don't fit is not repeated when it already stands at the top, and the newest events come last, below the work.

**D88. Two clocks only where it matters** (26 December 2026, the owner can change it). The audit trail tells the time of the organization, because its days are counted there and everyone must read the same record. When the reader's clock shows another time, that one stands below. All other pages use the reader's own time.

**D89. The command center uses the whole width** (26 December 2026, the owner said that it still looked the same; changes D87). The first thing that needs someone is a stage with the objects of the chain in large, the others are cards beside each other, then boxes in up to three columns, and the newest events in a row. Open findings are four crystals, the shape that a finding has everywhere. *Why:* with the sample data it is 1,537 px tall at 1440 px instead of 2,334, and the first screen shows everything that waits. *Cost:* on a phone it is still a long page, about 3,900 px.

**D90. Notifications can be put away** (26 December 2026, asked for by the owner). Pushing one to the left shows two buttons, and its menu has the same two. An archived one is read, has its own list and can come back. *Why no separate "dismiss":* a reminder that is deleted would be sent again, so putting away is the only way that lasts. They are removed after 90 days like the others.

**D91. Light colors** (26 December 2026, asked for by the owner; changes "dark only"). Dark stays what everyone starts with. The choice is in a cookie of this browser, so the server sends the right colors with the first byte and nothing flashes. *Why not in the account:* a dark room and a bright office are two places of one person. The landing and sign-in pages stay dark, because their pictures are.

**D92. Interactions of `interactions.md`** (26 December 2026, asked for by the owner). Holding a button is only for five steps: suspending a person or an organization, leaving, deleting a team and removing evidence. *Why not everywhere:* what has to be held often is only slow. The carousel is on the landing page and not on Projects, where it would hide all projects but one. No library was added.

**D93. A button shows its work for at least 0.7 seconds** (26 December 2026, asked for by the owner). A quick answer went from the word to the check at once, and nobody saw the bar. The answer itself is not held back: a refusal shows at once, and the check never comes before the server has answered. Loading shapes are made of glass, like the icons. Their light needs one second to cross, and they are gone in 0.15 seconds once the data is there: slower ones looked as if the app was lagging.

**D94. Text someone typed is not lost, and the way out stays in view** (26 December 2026). A comment that was not sent waits in the memory of the browser tab, for this person and this task only. It is never written to the disk of the computer, because a comment can describe a security hole; closing or reloading the tab makes the browser ask first. The title and the buttons of a dialog stay in view and only its fields scroll.

**D95. What was critical keeps its second person** (26 December 2026, the owner can change it; extends R11 and D58). An admin could lower a critical finding and then close it with a single retest. Now the database remembers that it was critical, until the finding is opened again after closing. *The price:* a finding that was critical only by mistake needs the second person too. Closing it as a false alarm is still possible for an admin.

**D96. An organization hears when someone moves their account** (26 December 2026). The other active admins get an email with the old and the new address. *Why not in the audit trail:* an account can belong to several organizations and is changed in its own transaction, so the change and its events could not be saved together. The sealed account events have it.

**D97. Downloads say what was in them** (26 December 2026, changes D75). Downloads of tasks are recorded as well, and all three kinds with their filters. An id is only written as "one chosen".

**D98. Small gaps of the third audit** (26 December 2026). Two systems cannot have the same name in the same environment; the same name in another environment is fine. Managers can add a task on the Tasks page. "All findings" leads back to the filters of before, which are kept only in memory. A page without the rights to see it still answers 200 with "We couldn't find this page" (A2): the API's 404 decides what is shown, and the web server does not know it yet when it starts to answer.

**D99. Without a connection the app stays** (26 December 2026). We use the setting `useOffline` of Next, which is still an experiment there: it holds the next page back until the server answers. *Instead of:* a service worker, which would keep pages of an organization on the computer. *Check at every update of Next:* `e2e/reach.spec.ts`. Next would send Server Actions again by itself, so think again before adding any; we have none. *What stays:* an error page of the proxy (502) still takes the place of the app.

**D100. Breakpoints follow the size of the letters** (26 December 2026). They are in `rem`. On a phone with very large letters the bar at the bottom shows icons only, and the names stay for screen readers.

**D101. The first picture is taken from the 3D scene** (26 December 2026). The landing page and the sign-in pages show the crystal of the brand, and the picture before the scene is its first moment. After a change to the scene, `scripts/hall-picture.mjs` takes both pictures again. *Why:* the audit saw one object turn into another one. On a computer whose graphics card is very busy the picture can stay for ten seconds or more: the page waits for the shaders without standing still, and does not force them.

**D102. What a real phone showed** (27 December 2026, the owner's Android phone with Chrome). The page now ends above the keyboard (`interactive-widget=resizes-content`), and the bar at the bottom gives way while something is typed on a low screen. *Why:* the keyboard covered the buttons of dialogs, which no test in a computer's browser can see. Safari on iPhones does not know this setting, and was not tried. On phones the crystal behind the sign-in pages turns and has its moving lights again (changes the end of D36). *Why:* it moved so little under the paper that it looked still, and a test now measures what changes on the screen, not only what runs.

**D103. All rights reserved** (31 December 2026, the owner's choice; answers the license part of Q4). Others may read the code, but need written permission to use it. *Why:* the project is to be proposed to a company, and what is given away under an open license cannot be taken back. It can still be opened later. `LICENSE` says "The SentinelDesk author" until the owner puts their full name there. Code from others keeps its own license.
