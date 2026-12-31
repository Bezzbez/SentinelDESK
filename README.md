# SentinelDesk

A workspace that links project tasks to the security findings they fix.

**Status:** in development, version 1 is being prepared (`docs/milestones/6-release.md`). The code is public to read. The app itself is not online: it runs on your own computer, with sample data.

![The command center with sample data](docs/images/command-center.webp)

|                                              |                                                 |
| -------------------------------------------- | ----------------------------------------------- |
| ![The map of findings](docs/images/map.webp) | ![A critical finding](docs/images/finding.webp) |

All pictures show sample data.

## What it does

- Every security finding is linked to the task that fixes it, and the task shows what it blocks.
- Nobody can retest their own fix. A critical finding also needs evidence and a third person before it closes.
- Projects, tasks on a board, assessments with a scope, reports to print, notifications and an audit trail.
- Several organizations in one installation, kept apart by the API and by the database.
- It never scans any system.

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

To run it on a server, with HTTPS and backups, see `docs/deployment.md`.

If somebody lost their authenticator app and all recovery codes, and you are sure who asks:

```sh
pnpm account:remove-app person@example.com
```

## Check it

```sh
pnpm lint
pnpm typecheck
pnpm test          # needs the services; uses its own databases
pnpm test:e2e      # real browser, real emails, its own database
```

The browser tests use the Edge or Chrome installed on your computer. Set `E2E_CHANNEL` to choose. Another engine: `pnpm exec playwright install firefox` once, then `E2E_BROWSER=firefox pnpm test:e2e`.
Set `E2E_CALM=1` to run them as someone who turned motion off.

## Layout

| Path                 | What it is                                                   |
| -------------------- | ------------------------------------------------------------ |
| `apps/web`           | The interface (Next.js)                                      |
| `apps/api`           | The API and every security decision (Express)                |
| `packages/contracts` | Request and response shapes shared by both                   |
| `packages/database`  | Tables, migrations and the organization-scoped client        |
| `deploy`             | Production images, HTTPS, backup and restore                 |
| `docs`               | Product rules, permissions, architecture, threats, decisions |
| `design`             | Brand images and the clickable prototype                     |

## License

All rights reserved (`LICENSE`). You may read the code. To use it, ask for written permission first.

`THIRD-PARTY-NOTICES.md` names the code that was copied into this repository, with its license.

## Start again from nothing

`docker compose down -v` deletes the local database and its data.
