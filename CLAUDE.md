# SentinelDesk

A workspace that links project tasks to the security findings they fix. Multi-tenant: every organization's data is isolated.

**Status:** Milestones 0 to 4 approved. Milestone 5 in progress. Update this line when a milestone is approved.

## Read before working
- Current milestone: `docs/milestones/`. Build only what it lists.
- Rules the product must follow: `docs/product-spec.md`. Who may do what: `docs/permissions.md`.
- Structure and API conventions: `docs/architecture.md`. Tables: `docs/data-model.md`.
- Threats and their tests: `docs/threat-model.md`. Look and words: `docs/design-system.md`.
- Decisions and open questions: `docs/decisions.md`. Add an entry when you make or change one.

## Stack
TypeScript strict, pnpm workspaces, Node 26. Web: Next.js App Router, React, Tailwind, shadcn/ui, TanStack Query. API: Express, Zod, Prisma, PostgreSQL. Tests: Vitest, Playwright. Do not swap or add a framework without the user's approval.

## Layout (created in Milestone 1)
- `apps/web` interface only. It makes no security decisions.
- `apps/api` the security boundary. Modules in `src/modules/<name>`.
- `packages/contracts` Zod schemas shared by web and API.
- `packages/database` Prisma schema, migrations, seed.
- `design/prototype` visual target with sample data. Never import from it.

## Hard rules
1. The API authorizes every request. Hidden buttons are not security.
2. Every tenant query goes through the organization-scoped data layer. Never take an organization, user, role or tester from the request body.
3. Outside your organization or not visible to you: 404. Visible but not allowed: 403.
4. A change and its audit event are saved in the same transaction. Audit rows are never edited or deleted.
5. Never log or commit passwords, tokens, cookies, evidence contents or `.env` files.
6. Migrations are append-only once merged.
7. No invented data in the interface. Seed data is labelled as sample data.
8. No scanning of any system from the app.

## Working
- One branch per milestone: `milestone/1-foundation`. Commit small. Push or publish only when the user asks.
- Build each feature end to end: contract, migration, API, permission tests, interface.
- Every new endpoint needs tests for: allowed, 401, 403, and 404 from another organization.
- Say "done" only with real command output. List anything skipped or failing.
- End a milestone with a demo path, test output and known gaps, then stop for approval.

## Commands
Setup: `pnpm install`, `pnpm env:init`, `pnpm services`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed`.
Work: `pnpm dev`, `pnpm admin:create "Name" email`.
Audit trail: `pnpm audit:verify` checks every seal. `pnpm audit:seal-old` runs once, after migrating a database from before Milestone 6.
Lost phone and recovery codes: `pnpm account:remove-app email`, after making sure who asks. Running it on a server: `docs/deployment.md`.
Check: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, `pnpm build`.
Two API test runs at once need different databases: `TEST_DB=name`.
