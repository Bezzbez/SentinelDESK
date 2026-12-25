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
| Members of the organization | all | all | name and role only |
| Teams and who is in them | all | all | all |
| Project and its tasks | all | where they are a member | where they are a member |
| Assessment | all | where they are a participant | where they are a participant |
| Finding | all | participant, owner, or linked to their project | participant, owner, or linked to their project |
| Evidence links | all | participant, owner, or managing the linked project | participant or finding owner |
| Audit trail | all | events of their projects | their own events |
| Notifications | their own | their own | their own |

Membership in a project comes from being added directly or through a team.

## What each person can do
"Own" means they are the owner of that task or finding. Every manager permission applies only to records they can see.

| Action | Admin | Manager | Member |
|---|---|---|---|
| Invite, suspend, change role | yes | no | no |
| End another person's sessions | yes | no | no |
| Change organization settings | yes | no | no |
| Create a project | yes | yes | no |
| Edit, complete, archive, restore a project | yes | yes | no |
| Manage project members | yes | yes | no |
| Create a team | yes | yes | no |
| Change or delete a team | yes | teams they belong to | no |
| Create, assign, reschedule a task | yes | yes | no |
| Change a task's status | yes | yes | own |
| Comment | yes | yes | yes |
| Edit or delete a comment | own | own | own |
| Create an assessment, set scope and participants | yes | yes | no |
| Add a finding | yes | participant | participant |
| Plan the fix, link to a task | yes | yes | no |
| Start a fix, send it to retest | yes | yes | own |
| Record a retest | yes, if R5 allows | yes, if R5 allows | participant, if R5 allows |
| Reopen a finding | yes | yes | participant |
| Lower a severity, extend a due date | yes, not own | yes, not own | no |
| Export a report | yes | participant | no |

## Safeguards
- The last admin of an organization cannot be suspended, demoted or leave.
- Nobody can change their own role.
- A role change or suspension takes effect on the next request and ends that person's sessions.
- An admin who is suspended or loses the role also loses the open invitations they sent.
- An organization that suspended someone cannot see when they last signed in or end their sessions.
- Changing a password, email address or second factor needs the current password again.

## Field rules
The API accepts only listed fields and rejects unknown ones. These are never accepted from the browser: organization, author, tester, role of the caller, timestamps, audit data, derived labels.

## Differences from the prototype
The prototype shows every record to everyone and lets any active person retest. The tables above are stricter and take priority.
