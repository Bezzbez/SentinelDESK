# Milestone 6: Hardening and release

**Goal:** the known gaps are closed, and a version can be shown publicly.

Part A was added on 25 December 2026, when the project owner asked for every known gap to be closed here. Later that day they asked to finish everything. So part B was built as far as it does not need Q4, and the problems of the frontend audit were fixed (`docs/audit/README.md`).

## Part A: close the known gaps

### Missing features
1. **Reminders for findings.** The owner of an open finding is told three days before it is due and when it is overdue, like the owner of a task.
2. **Prompt reminders.** They are checked every minute instead of every 10.
3. **Dragging on the board.** A card can be dragged to the next column that the rules allow. The menu stays, for the keyboard and for screen readers.
4. **Leaving an organization.** Anyone can leave by themselves. What they own must be handed over first, and the last admin cannot leave.
5. **Long lists.** People and Organizations load in pages and can be searched. Choosing a person in a form still finds everyone.
6. **Any active member as project lead.** Making someone the lead gives them access to the project in the same step.

### Security limits
1. **Earlier task owners.** Everyone who ever owned the task counts as involved when a finding is linked to it, so none of them can retest that fix.
2. **Two people who agree to lie.** No program can prove a test was real. A critical finding now needs a third person, an admin or manager without a part in it, before it closes (R11).
3. **Accounts without an authenticator app.** The password alone no longer finishes the setup. The person also confirms through a link sent to their email address, unless they have just opened one.
4. **Changes made directly in the database.** Every audit event is sealed with a key that is not in the database, together with the seal before it. A command checks the whole trail and names the first record that was changed or removed.
5. **Numbers that say too much.** New findings get numbers that do not count up. Every new project address ends in a few random letters, taken or not. What exists keeps its number and address.
6. **Who really runs an organization.** An invitation shows the names and email addresses of its admins before anyone joins, and says when it has none yet.

## Part B: release

### Before starting
Q4 is answered.

### Build
- Production Docker images, a deployment guide, database backup and a tested restore.
- The ASVS Level 2 record: passed, failed or not applicable, with evidence for each requirement.
- An OWASP ZAP scan of the local app. The project owner runs Burp Suite; findings are recorded and fixed.
- Accessibility and performance measurements, including real phones, Safari and a screen reader. The project owner helps with the devices.
- A security review of part A.
- README with screenshots of sample data, license, release notes.

## Done when
- Every gap of part A has a test that fails without its fix, and is gone from the lists of known limits. What cannot be closed fully is written there with what remains.
- No critical or high security finding is open.
- All tests pass and the production build runs from a clean clone.
- A backup has been restored successfully.
- Git history contains no secrets and no inspiration images.
- The project owner approves publication. Nothing becomes public before that.

## State on 26 December 2026
| Done when | State |
|---|---|
| Gaps of part A have tests and left the lists | Yes. What remains is in `threat-model.md`, "Known limits" |
| No critical or high security finding is open | None known in our own code. A ZAP scan found nothing real (`threat-model.md`). The finished Caddy program has 8 known holes rated high that wait for a newer Caddy (`asvs.md`, V15.2.1); look again before going online. The security review of part A was done by the assistant that also built it; its requests through Burp Suite found nothing either, and neither did the owner's own test by hand (`threat-model.md`) |
| Tests pass, and a clean clone builds | Yes, also as images (`deployment.md`) |
| A backup was restored | Yes, next to the database in use and in its place. A damaged backup is refused |
| No secrets or inspiration images in Git | Yes, checked with gitleaks over the whole history |
| The owner approves publication | Yes, for the code: public on GitHub since 31 December 2026, by the owner's decision, with all rights reserved (D103). The app is not hosted for now (Q4) |

Tried by the owner on their Android phone with Chrome, over a cable, on 27 December 2026 with sample data: signing in with the emailed link and an authenticator app, and the work pages. Three things were wrong and are fixed: the keyboard covered the buttons of dialogs, the picture behind the sign-in pages looked still (D102), and the sample account had no notifications to look at. The owner tried it again and found it good.

The owner did their own test with Burp Suite on 31 December 2026 and found nothing wrong (`threat-model.md`).

Still to do with the owner: an iPhone and Safari, a screen reader, and attack 14 of the Burp Suite guide once more.
