# Permissions

The API enforces this file. Tests are generated from the tables, so a change here needs a change there.

## How a request is checked
In this order, stopping at the first failure:
1. **Session** valid and not expired, otherwise 401.
2. **Account** active and not suspended, otherwise 401 and the session is revoked.
3. **Membership** in the organization named in the URL, otherwise 404.
4. **Visible:** can this person see this record? Otherwise 404.
5. **Allowed:** does the role permit the action on it? Otherwise 403.
6. **State:** do the product rules allow it now? Otherwise 409 with the rule that stopped it.

A 404 for steps 3 and 4 never reveals that the record exists.

## Roles
- **Admin** runs one organization.
- **Manager** runs the projects they belong to.
- **Member** works in the projects they belong to.
- **Platform admin** is a separate flag on the account, not a role. It can create, list, suspend and restore organizations. It can invite an organization's first admin again, but only until someone joins, and never to a platform admin's own account. It gives no access to members, projects, findings or evidence.

A person has one role in each organization and may differ between organizations.

## What each person can see
| Record | Admin | Manager | Member |
|---|---|---|---|
| Members of the organization | all | all | name and role only, no suspended people |
| Teams and who is in them | all | all | all |
| Project and its tasks | all | where they are a member | where they are a member |
| Assessment | all | where they are a participant | where they are a participant |
| Finding | all | participant, owner, or linked to their project | participant, owner, or linked to their project |
| Evidence, also the link of a retest | all | participant, owner, or linked to their project | participant or finding owner |
| Report of an assessment | all | where they are a participant | none |
| List of systems | all | all | none |
| Search of every page | everything that the rows above allow | the same | the same, so no systems and no suspended people |
| Findings opened and closed by week, open now, days to close | of all findings | of the findings they can see | of the findings they can see |
| Audit trail | all | events of the projects, tasks, findings and assessments they can see | their own events |
| Notifications | their own | their own | their own |

Membership in a project comes from being added directly or through a team. Whoever becomes the lead is added directly in the same step.

Searching for something hidden, also by its number, gives the same answer as for something that does not exist. People are found by name, never by email address.

A finding connects an assessment and a project, and its reader may see only one of them. The name of the other is left out, on every page and in the history (D38). A project with a finding shows its number, title, severity, status, description and retest notes to all of its people.

## What each person can do
"Own" means they are the owner of that task or finding. Every manager permission applies only to records they can see.

| Action | Admin | Manager | Member |
|---|---|---|---|
| Invite, suspend, change role | yes | no | no |
| End another person's sessions | yes | no | no |
| Change organization settings | yes | no | no |
| Leave the organization | yes, not the last one | yes | yes |
| Create a project | yes | yes | no |
| Edit, complete, archive, restore a project | yes | yes | no |
| Manage project members | yes | yes | no |
| Create a team | yes | yes | no |
| Change or delete a team | yes | teams they belong to | no |
| Create, assign, reschedule a task | yes | yes | no |
| Change a task's status | yes | yes | own |
| Comment | yes | yes | yes |
| Edit or delete a comment | own | own | own |
| Create an assessment | yes | yes | no |
| Edit, start or complete an assessment, change who takes part | yes | participant | no |
| Add or edit a system | yes | yes | no |
| Add a finding | yes | participant | participant |
| Edit a finding, give it to someone else | yes | yes | no |
| Plan the fix, link to a task | yes | yes | no |
| Move a finding to another task, or out of its task | yes | if they see its project | no |
| Start a fix, send it to retest | yes | yes | own |
| Record a retest | yes, if R5 allows | yes, if R5 allows | participant, if R5 allows |
| Confirm the passed retest of a critical finding, or send it back | yes, if R11 allows | yes, if R11 allows | no |
| Mark the task as done in the step that closes its finding | yes | if they see its project | no |
| Close a finding without a fix | yes, not own | not Critical, not own | no |
| Reopen a finding | yes | yes | participant |
| Add evidence | yes | if they see the evidence | participant or own |
| Remove evidence | yes | if they see the evidence | what they added |
| Extend a due date, lower a severity below Critical | yes, not own | yes, not own | no |
| Lower a severity from Critical | yes, not own | no | no |
| Open or print a report | yes | participant | no |
| Download tasks or findings as a file | what they see | what they see | what they see |
| Download the audit trail as a file | yes | no | no |

"Not own" also excludes anyone who owned the finding since it was last opened.

Someone can leave once nobody would miss them: the active projects they lead, their unfinished tasks in active projects and their open findings need a new owner first. The answer names only what they can see.

Lists are sorted only by what the reader sees in them. Sorting people by their last sign-in is for admins and managers, and suspended people come last there, because their time is not shown. A file never holds more than the page it comes from, and leaves out evidence and the notes of retests.

Whoever holds a working invitation link sees the organization's name and the names and emails of its active admins, before joining.

## Safeguards
- The last admin of an organization cannot be suspended, demoted or leave.
- Nobody can change their own role.
- A role change or suspension takes effect on the next request and ends that person's sessions.
- An admin who is suspended or loses the role also loses the open invitations they sent.
- An organization cannot bring back, change or sign out someone who left. It can invite them, and they decide.
- An organization that suspended someone cannot see when they last signed in or end their sessions.
- Changing a password needs the current one. A new email address, authenticator app or list of recovery codes needs the password and a code.
- Adding the first authenticator app needs the password and proof of the email address: a link opened in the same browser.

## Field rules
The API accepts only listed fields and rejects unknown ones. These are never accepted from the browser: organization, author, tester, role of the caller, timestamps, audit data, derived labels.

## Differences from the prototype
The prototype shows every record to everyone and lets any active person retest. The tables above are stricter and take priority.
