# SentinelDesk

A workspace that links project tasks to the security findings they fix.

**Status:** in development. Milestones 1 to 3 of 6 are done: accounts, organizations, projects, tasks, notifications and the audit trail. Milestone 4, the Security Lab with assessments, findings and retests, is being built. See `docs/milestones/`.

## Start it on your computer

You need Node 26, pnpm 12 and Docker Desktop (running).

```sh
pnpm install
pnpm env:init      # creates .env with random secrets
pnpm services      # PostgreSQL on 5433, test mailbox on 8025
pnpm db:generate
pnpm db:migrate
pnpm audit:seal-old  # once: seals audit events from before there were seals
pnpm db:seed       # sample organizations; prints their passwords once
pnpm dev
```

Open http://localhost:3000 in an up-to-date browser. Very old versions refuse the strict
session cookie on localhost, so signing in never finishes there (seen in Chrome 137). Emails arrive at http://localhost:8025.

The first sign-in asks for an authenticator app. Any app that supports 6-digit codes works. The
sample people first confirm their address with a link, which arrives in the test mailbox.

To create a platform admin, who can add organizations but cannot see inside them:

```sh
pnpm admin:create "Your Name" you@example.com
```

To check that nobody changed the audit trail directly in the database:

```sh
pnpm audit:verify
```

It names the first problem of each organization. Keep the numbers it prints: they only grow.

## Check it

```sh
pnpm lint
pnpm typecheck
pnpm test          # needs the services; uses its own databases
pnpm test:e2e      # real browser, real emails, its own database
```

The browser tests use the Edge or Chrome installed on your computer. Set `E2E_CHANNEL` to choose.
Set `E2E_CALM=1` to run them as someone who turned motion off.

## Layout

| Path                 | What it is                                                   |
| -------------------- | ------------------------------------------------------------ |
| `apps/web`           | The interface (Next.js)                                      |
| `apps/api`           | The API and every security decision (Express)                |
| `packages/contracts` | Request and response shapes shared by both                   |
| `packages/database`  | Tables, migrations and the organization-scoped client        |
| `docs`               | Product rules, permissions, architecture, threats, decisions |
| `design`             | Brand images and the clickable prototype                     |

## Code from others

`THIRD-PARTY-NOTICES.md` names the code that was copied into this repository, with its license.

## Start again from nothing

`docker compose down -v` deletes the local database and its data.
