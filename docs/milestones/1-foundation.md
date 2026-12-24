# Milestone 1: Foundation, login and organizations

**Goal:** a person can be invited, sign in and manage members, and two organizations cannot see each other.

## Before starting
- Docker Desktop is running.
- Q1 and Q2 are answered: see D14 and D15.

## Steps
Each step ends working and tested.
1. **Prove the risky parts.** Small tests of three things: row-level security with Prisma, the `__Host-` cookie on localhost in Chrome, Edge and Firefox, and the pinned versions building together. If one fails, stop and record a new decision.
2. **Workspace.** The layout in `architecture.md`, Docker Compose with PostgreSQL and Mailpit, checked environment variables, lint, types, tests, CI file, secret scan.
3. **Accounts.** Sign-in, logout, password change and reset, session list and revocation, CSRF, rate limits, security events.
4. **Organizations.** Members, roles, invitations, suspension, `audit_event`, the three isolation layers, a command that creates the first platform admin.
5. **Second factor.** Authenticator codes and recovery codes, required for everyone (D14).
6. **Interface.** Tokens, SVG wordmark, app shell, sign-in, reset, invitation, People, account and sessions pages, and an Organizations page for platform admins (D18).

## Done when
- A person in organization A gets 404 for every organization B route.
- An unfiltered query as the API's database user returns one organization's rows.
- A revoked, expired or suspended session gets 401 on its next request.
- A member who tries to change a role gets 403.
- The last admin cannot be demoted or suspended.
- Updating or deleting an audit row fails as the API's database user.
- A sixth wrong password in 15 minutes gets 429.
- Threat tests marked 1 in `threat-model.md` pass.
- A clean clone starts by following the README.
- Playwright: invite, accept, sign in, change role, sign out.

## Not in this milestone
Projects, tasks, findings, dashboards, 3D.
