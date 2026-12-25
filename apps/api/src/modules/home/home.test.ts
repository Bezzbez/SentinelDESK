import type { Home } from '@sentineldesk/contracts';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createHarness } from '../../../test/harness';
import { fromDay, todayIn } from '../../core/dates';
import { type Person, setMember } from '../organizations/testing';
import { createScene, type Scene } from '../tasks/testing';

vi.mock('../../core/dates', async (original) => {
  const dates = await original<typeof import('../../core/dates')>();
  return { ...dates, todayIn: vi.fn(dates.todayIn) };
});

const h = createHarness();
/** Counts straight from the tables, as their owner, without any of the API's code. */
const raw = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL });
let scene: Scene;
beforeAll(() => raw.connect());
beforeEach(async () => {
  scene = await createScene(h);
});
afterEach(() => vi.useRealTimers());
afterAll(async () => {
  await raw.end();
  await h.close();
});

const home = async (by: Person) => {
  const res = await by.client.call('get', `${scene.base}/home`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Home;
};
/** Without any findings, only late tasks need attention. */
const lateTasks = ({ attention }: Home) =>
  attention.items.map((item) => {
    if (item.why !== 'late') throw new Error(`Not a late task: ${item.why}`);
    return item.task;
  });
const number = async (sql: string, values: unknown[] = []) =>
  Number(
    (await raw.query(`select count(*) as n from ${sql}`, [scene.org.id, ...values])).rows[0].n,
  );

/** Work in every state, in projects seen directly, through a team, not at all, and ended. */
async function fill() {
  const organizationId = scene.org.id;
  const viaTeam = await h.createProject(scene.org, scene.otherManager);
  const hidden = await h.createProject(scene.org, scene.otherManager);
  const calm = await h.createProject(scene.org, scene.manager);
  const ended = await h.createProject(scene.org, scene.manager, [scene.member]);
  await scene.inOrg(async (t) => {
    const { id: teamId } = await t.team.create({ data: { organizationId, name: 'Core' } });
    for (const person of [scene.manager, scene.member])
      await t.teamMember.create({
        data: { organizationId, teamId, membershipId: person.membershipId },
      });
    await t.projectTeam.create({ data: { organizationId, teamId, projectId: viaTeam.id } });
  });
  for (const project of [scene.project, viaTeam, hidden, ended])
    for (const owner of [scene.member, scene.manager, scene.admin])
      for (const endsIn of [-9, -1, 0, 2, 3])
        for (const status of ['todo', 'in_review', 'done'] as const)
          await h.createTask(scene.org, project, owner, { startsIn: -20, endsIn, status });
  await h.createTask(scene.org, calm, scene.manager, { endsIn: 30 });
  // Finished in time or not, it no longer puts the project at risk.
  await h.createTask(scene.org, calm, scene.manager, { endsIn: -2, status: 'done' });
  await scene.inOrg((t) =>
    t.project.update({ where: { id: ended.id }, data: { status: 'completed' } }),
  );
  await setMember(h, scene.org, scene.colleague, { status: 'suspended' });
  const invitation = (data: object) => ({
    organizationId,
    email: `${crypto.randomUUID()}@halden.example`,
    role: 'member' as const,
    tokenHash: Buffer.from(crypto.randomUUID()),
    expiresAt: new Date(Date.now() + 60_000),
    ...data,
  });
  await scene.inOrg((t) =>
    t.invitation.createMany({
      data: [
        invitation({}),
        invitation({}),
        invitation({ expiresAt: new Date(Date.now() - 60_000) }),
        invitation({ revokedAt: new Date() }),
        invitation({ acceptedAt: new Date() }),
      ],
    }),
  );
}

const sees = `(
  $2 = 'admin'
  or p.id in (select project_id from project_member where membership_id = $3)
  or p.id in (select pt.project_id from project_team pt
              join team_member tm on tm.team_id = pt.team_id where tm.membership_id = $3))`;
const open = `task t join project p on p.id = t.project_id
  where t.organization_id = $1 and p.status = 'active' and t.status <> 'done' and ${sees}`;
const today = `(now() at time zone 'UTC')::date`;

it.each(['admin', 'manager', 'member'] as const)(
  'every number for the %s equals a count in the database, and the list behind it',
  async (role) => {
    await fill();
    const who = scene[role];
    const as = [role, who.membershipId];
    const tasksOf = async (more: string) => ({
      unfinished: await number(`${open} ${more}`, as),
      late: await number(`${open} ${more} and t.ends_on < ${today}`, as),
      dueSoon: await number(
        `${open} ${more} and t.ends_on >= ${today} and t.ends_on <= ${today} + 2`,
        as,
      ),
    });
    const project = `project p where p.organization_id = $1 and p.status = 'active' and ${sees}`;
    const mine = await tasksOf('and t.owner_id = $3');
    const everyone = await tasksOf('');
    const answer = await home(who);

    expect(answer.mine).toEqual(mine);
    expect(mine.late).toBeGreaterThan(0);
    expect(answer.projects).toEqual(
      role === 'member'
        ? null
        : {
            active: await number(project, as),
            blocked: 0,
            atRisk: await number(
              `${project} and exists (select 1 from task t where t.project_id = p.id
                and t.status <> 'done' and t.ends_on < ${today})`,
              as,
            ),
            tasks: everyone,
          },
    );
    expect(answer.people).toEqual(
      role === 'admin'
        ? {
            active: await number(`membership where organization_id = $1 and status = 'active'`),
            suspended: await number(
              `membership where organization_id = $1 and status = 'suspended'`,
            ),
            openInvitations: await number(`invitation where organization_id = $1
              and accepted_at is null and revoked_at is null and expires_at > now()`),
          }
        : null,
    );
    expect(answer.attention.total).toBe(role === 'member' ? mine.late : everyone.late);

    // The number and the list it opens agree.
    if (answer.projects) {
      const res = await who.client.call(
        'get',
        `/orgs/${scene.org.slug}/projects?health=at_risk&limit=100`,
      );
      expect(res.body.projects).toHaveLength(answer.projects.atRisk);
    }
    for (const [owner, numbers] of [
      ['&owner=me', mine],
      ['', everyone],
    ] as const)
      for (const filter of ['unfinished', 'late', 'dueSoon'] as const) {
        const res = await who.client.call(
          'get',
          `${scene.base}/tasks?limit=100&${filter}=true${owner}`,
        );
        expect(res.body.next).toBeNull();
        expect(res.body.tasks, `${filter}${owner}`).toHaveLength(numbers[filter]);
      }
  },
);

it('leads with the oldest late tasks, and the next ones to finish', async () => {
  await fill();
  const forMember = await home(scene.member);
  expect(lateTasks(forMember).length).toBeLessThanOrEqual(10);
  for (const task of lateTasks(forMember))
    expect(task).toMatchObject({ late: true, owner: { id: scene.member.membershipId } });
  const forManager = await home(scene.manager);
  expect(lateTasks(forManager)).toHaveLength(10);
  expect(forManager.attention.total).toBeGreaterThan(10);
  const days = lateTasks(forManager).map((task) => task.endsOn);
  expect(days).toEqual([...days].sort());

  expect(forMember.next).toHaveLength(5);
  for (const task of forMember.next)
    expect(task).toMatchObject({ late: false, owner: { id: scene.member.membershipId } });
  expect(forMember.next.every((task) => task.status !== 'done')).toBe(true);
});

it('is calm and complete when there is nothing to do', async () => {
  const none = { unfinished: 0, late: 0, dueSoon: 0 };
  expect(await home(scene.otherMember)).toEqual({
    mine: none,
    projects: null,
    people: null,
    progress: [],
    recent: [],
    findings: { critical: 0, high: 0, medium: 0, low: 0 },
    attention: { total: 0, items: [] },
    conflicts: { total: 0, findings: [] },
    next: [],
  });
});

it('asks for the date once, so that midnight cannot fall between a number and its list', async () => {
  await scene.inOrg((t) =>
    t.task.update({
      where: { id: scene.task.id },
      data: { startsOn: fromDay('2026-06-01'), endsOn: fromDay('2026-06-10') },
    }),
  );
  // Midnight comes right after the first look at the date.
  vi.mocked(todayIn).mockReturnValueOnce('2026-06-10').mockReturnValue('2026-06-11');
  const { mine, attention, next } = await home(scene.member).finally(() =>
    vi.mocked(todayIn).mockReset(),
  );
  expect([mine.late, attention.total, attention.items.length]).toEqual([0, 0, 0]);
  expect(next).toHaveLength(1);
});

it("late changes at midnight in the organization's time zone", async () => {
  await scene.inOrg(async (t) => {
    await t.organization.update({
      where: { id: scene.org.id },
      data: { timeZone: 'Asia/Tokyo' },
    });
    await t.task.update({
      where: { id: scene.task.id },
      data: { startsOn: fromDay('2026-06-01'), endsOn: fromDay('2026-06-10') },
    });
  });
  const at = async (time: string) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(time) });
    // The session must be of the same time.
    await h.db.accounts.session.updateMany({
      where: { userId: scene.member.user.id },
      data: { lastUsedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) },
    });
    return (await home(scene.member)).mine;
  };
  expect(await at('2026-06-10T14:59:59Z')).toEqual({ unfinished: 1, late: 0, dueSoon: 1 });
  expect(await at('2026-06-10T15:00:00Z')).toEqual({ unfinished: 1, late: 1, dueSoon: 0 });
});
