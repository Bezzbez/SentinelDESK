import type { TenantDb } from '@sentineldesk/database';
import type { Org } from '../../../test/harness';
import { type Harness, type Person, withOwner } from '../organizations/testing';

/** What a person sees of a refusal. */
export const refusal = (res: { status: number; body: { error?: { code: string } } }) => [
  res.status,
  res.body.error?.code,
];

export const eventsOf = (h: Harness, org: Org, recordId: string) =>
  h.db.forOrganization(org.id, (t) =>
    t.auditEvent.findMany({ where: { recordId }, orderBy: [{ at: 'asc' }, { id: 'asc' }] }),
  );

interface Named {
  id: string;
  name: string;
}
const named = (person: Person | Named): Named =>
  'membershipId' in person ? { id: person.membershipId, name: person.user.name } : person;

/** What an audit event says when people or teams were replaced. Give them in order of name. */
export const replaced = (from: (Person | Named)[], to: (Person | Named)[]) => {
  const words = (rows: (Person | Named)[]) => rows.map((row) => named(row).name).join(', ') || null;
  const ids = (rows: (Person | Named)[]) => rows.map((row) => named(row).id);
  return { from: words(from), to: words(to), fromIds: ids(from), toIds: ids(to) };
};

export const createTeamOf = (h: Harness, org: Org, members: Person[], name = 'Sample team') =>
  h.db.forOrganization(org.id, async (t) => {
    const team = await t.team.create({ data: { organizationId: org.id, name } });
    await t.teamMember.createMany({
      data: members.map(({ membershipId }) => ({
        organizationId: org.id,
        teamId: team.id,
        membershipId,
      })),
    });
    return team;
  });

export const giveTeam = (h: Harness, org: Org, projectId: string, teamId: string) =>
  h.db.forOrganization(org.id, (t) =>
    t.projectTeam.create({ data: { organizationId: org.id, projectId, teamId } }),
  );

/**
 * Holds one team, project or organization until every request is waiting for it, so that a race happens every
 * time. `meanwhile` is saved just before the first of them continues.
 */
export async function whileLocked<T>(
  h: Harness,
  org: Org,
  table: 'team' | 'project' | 'organization',
  id: string,
  start: (() => Promise<T>)[],
  meanwhile?: (t: TenantDb) => Promise<unknown>,
) {
  let running: Promise<T>[] = [];
  await h.db.forOrganization(org.id, async (t) => {
    if (table === 'team') await t.$queryRaw`select id from team where id = ${id}::uuid for update`;
    else if (table === 'project')
      await t.$queryRaw`select id from project where id = ${id}::uuid for update`;
    else await t.$queryRaw`select id from organization where id = ${id}::uuid for update`;
    const [holder] = await t.$queryRaw<{ pid: number }[]>`select pg_backend_pid() as pid`;
    running = start.map((run) => run());
    await waitForWaiters(holder!.pid, running.length);
    await meanwhile?.(t);
  });
  return Promise.all(running);
}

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
