import type { Role } from '@sentineldesk/contracts';
import pg from 'pg';
import type { TenantDb } from '@sentineldesk/database';
import type { Client, createHarness, Org } from '../../../test/harness';
import { lockOrganization } from './repository';

/**
 * The names both connections must use, as test/setup.ts builds them. These tests break tables on
 * purpose and run the real seed, so they must never reach the development database.
 */
export function requireTestDatabase(env: NodeJS.ProcessEnv) {
  const wanted = `sentineldesk_test_${(env.TEST_DB ?? 'main').replace(/[^a-z0-9_]/g, '')}`;
  for (const name of ['DATABASE_URL', 'DATABASE_OWNER_URL']) {
    const found = new URL(env[name] ?? 'missing:/').pathname.slice(1);
    if (found !== wanted) throw new Error(`${name} must point at ${wanted}, not "${found}".`);
  }
  return wanted;
}
requireTestDatabase(process.env);

export type Harness = ReturnType<typeof createHarness>;
export type Person = Awaited<ReturnType<Harness['createPerson']>>;

export const auditOf = (h: Harness, org: { id: string }) =>
  h.db.forOrganization(org.id, (t) => t.auditEvent.findMany({ orderBy: { at: 'asc' } }));

export const memberOf = (h: Harness, org: Org, person: Person) =>
  h.db.forOrganization(org.id, (t) =>
    t.membership.findUniqueOrThrow({ where: { id: person.membershipId } }),
  );

export const setMember = (
  h: Harness,
  org: Org,
  person: Person,
  data: { role?: Role; status?: 'active' | 'suspended' },
) =>
  h.db.forOrganization(org.id, (t) =>
    t.membership.update({ where: { id: person.membershipId }, data }),
  );

/** One organization with an admin, a manager and a member. */
export async function createTeam(h: Harness) {
  const org = await h.createOrg();
  const [admin, manager, member] = await Promise.all([
    h.createPerson(org, 'admin'),
    h.createPerson(org, 'manager'),
    h.createPerson(org, 'member'),
  ]);
  return { org, admin, manager, member };
}

export const isSignedIn = async (client: Client) => {
  const { status } = await client.call('get', '/platform/orgs');
  return status !== 401;
};

/**
 * Holds the organization's lock until every request is waiting for it, so all of them have
 * passed the first permission check. This makes a race happen every time.
 * `meanwhile` is a change that is saved just before the first of them gets the lock.
 */
export async function allAtOnce<T>(
  h: Harness,
  org: Org,
  start: (() => Promise<T>)[],
  meanwhile?: (t: TenantDb) => Promise<unknown>,
) {
  let running: Promise<T>[] = [];
  await h.db.forOrganization(org.id, async (t) => {
    await lockOrganization(t, org.id);
    running = start.map((run) => run());
    const [holder] = await t.$queryRaw<{ pid: number }[]>`select pg_backend_pid() as pid`;
    await waitForWaiters(holder!.pid, running.length);
    await meanwhile?.(t);
  });
  return Promise.all(running);
}

export async function withOwner<T>(run: (owner: pg.Client) => Promise<T>) {
  const owner = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL });
  await owner.connect();
  try {
    return await run(owner);
  } finally {
    await owner.end();
  }
}

/** Follows who waits for whom, so requests of other test files are not counted. */
const waitForWaiters = (holder: number, count: number) =>
  withOwner(async (owner) => {
    for (let i = 0; i < 200; i++) {
      const { rows } = await owner.query<{ waiting: number }>(
        `with recursive queue (pid) as (
           select $1::int
           union
           select a.pid from pg_stat_activity a join queue q on q.pid = any (pg_blocking_pids(a.pid))
           where a.datname = current_database()
         )
         select count(*)::int - 1 as waiting from queue`,
        [holder],
      );
      if ((rows[0]?.waiting ?? 0) >= count) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('The requests never waited for the lock.');
  });

/** Runs with a database that refuses the audit rows matching a condition. */
export async function withBrokenAudit<T>(refuse: string, run: () => Promise<T>) {
  const name = `broken_${crypto.randomUUID().replaceAll('-', '')}`;
  await withOwner((o) =>
    o.query(`alter table audit_event add constraint ${name} check (not (${refuse})) not valid`),
  );
  try {
    return await run();
  } finally {
    await withOwner((o) => o.query(`alter table audit_event drop constraint ${name}`));
  }
}
