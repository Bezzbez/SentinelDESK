import type { Logger } from 'pino';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../../test/harness';
import { fromDay } from '../../core/dates';
import { createLab, type Lab } from '../findings/testing';
import { setMember } from '../organizations/testing';
import { createScene, type Scene } from '../tasks/testing';
import { removeOldNotifications, sendReminders, startReminders } from './reminders';
import { batch } from './repository';

const h = createHarness();
const log = { error: vi.fn(), info: vi.fn() } as unknown as Logger;
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
  vi.clearAllMocks();
});
afterAll(() => h.close());

const endsOn = (day: string, data = {}) =>
  scene.inOrg((t) =>
    t.task.update({
      where: { id: scene.task.id },
      data: { startsOn: fromDay('2026-01-01'), endsOn: fromDay(day), ...data },
    }),
  );
/** Asks for all organizations, then leaves alone those of the tests that run at the same time. */
const only = (...scenes: Scene[]): typeof h.db => ({
  ...h.db,
  forPlatform: async (work) => {
    const found = (await h.db.forPlatform(work)) as { id: string }[];
    return found.filter(({ id }) => scenes.some(({ org }) => org.id === id)) as never;
  },
});
const run = (at: string) => sendReminders(only(scene), log, new Date(at));
const clean = (at: string) => removeOldNotifications(only(scene), log, new Date(at));
const sent = async () => {
  const rows = await scene.inOrg((t) => t.notification.findMany({ orderBy: { kind: 'asc' } }));
  return rows.map(({ kind, recipientId }) => [kind, recipientId]);
};

const kinds = async () => (await sent()).map(([kind]) => kind);

describe('a reminder', () => {
  it('is sent once, however often and however parallel the job runs', async () => {
    await endsOn('2026-06-10');
    await run('2026-06-09T12:00:00Z');
    await run('2026-06-09T12:10:00Z');
    await Promise.all(Array.from({ length: 6 }, () => run('2026-06-09T12:20:00Z')));
    expect(await sent()).toEqual([['due_soon', scene.member.membershipId]]);

    await run('2026-06-11T00:00:00Z');
    await Promise.all(Array.from({ length: 6 }, () => run('2026-06-11T00:10:00Z')));
    expect(await sent()).toEqual([
      ['due_soon', scene.member.membershipId],
      ['late', scene.member.membershipId],
    ]);
    expect(log.error).not.toHaveBeenCalled();
  });

  it.each([
    ['UTC', '2026-06-07T23:59:59Z', '2026-06-08T00:00:00Z', '2026-06-11T00:00:00Z'],
    ['Asia/Tokyo', '2026-06-07T14:59:59Z', '2026-06-07T15:00:00Z', '2026-06-10T15:00:00Z'],
    ['America/New_York', '2026-06-08T03:59:59Z', '2026-06-08T04:00:00Z', '2026-06-11T04:00:00Z'],
  ])('changes at midnight in %s', async (timeZone, early, soon, late) => {
    await scene.inOrg((t) =>
      t.organization.update({ where: { id: scene.org.id }, data: { timeZone } }),
    );
    await endsOn('2026-06-10');
    await run(early);
    expect(await sent()).toEqual([]);
    await run(soon);
    expect(await kinds()).toEqual(['due_soon']);
    await run(new Date(new Date(late).getTime() - 1).toISOString());
    expect(await sent()).toHaveLength(1);
    await run(late);
    expect(await kinds()).toEqual(['due_soon', 'late']);
  });

  it('starts again with a new end date or a new owner', async () => {
    await endsOn('2026-06-10');
    await run('2026-06-11T12:00:00Z');
    await endsOn('2026-06-11');
    await run('2026-06-12T12:00:00Z');
    expect(await sent()).toHaveLength(2);
    await endsOn('2026-06-11', { ownerId: scene.colleague.membershipId });
    await run('2026-06-12T12:10:00Z');
    expect(await sent()).toHaveLength(3);
    expect((await sent()).at(-1)).toEqual(['late', scene.colleague.membershipId]);
  });

  it('never comes for finished work, ended projects, or people without access', async () => {
    await endsOn('2026-06-10', { status: 'done', doneAt: new Date() });
    await run('2026-06-11T12:00:00Z');
    await endsOn('2026-06-10', { status: 'todo', doneAt: null });
    await scene.setProject('completed');
    await run('2026-06-11T12:00:00Z');
    await scene.setProject('active');
    await setMember(h, scene.org, scene.member, { status: 'suspended' });
    await run('2026-06-11T12:00:00Z');
    await setMember(h, scene.org, scene.member, { status: 'active' });
    await scene.leave(scene.member);
    await run('2026-06-11T12:00:00Z');
    expect(await sent()).toEqual([]);

    // A suspended organization, in which everything else is as it should be.
    await scene.inOrg((t) =>
      t.projectMember.create({
        data: {
          organizationId: scene.org.id,
          projectId: scene.project.id,
          membershipId: scene.member.membershipId,
        },
      }),
    );
    const set = (status: 'active' | 'suspended') =>
      scene.inOrg((t) => t.organization.update({ where: { id: scene.org.id }, data: { status } }));
    await set('suspended');
    await run('2026-06-11T12:00:00Z');
    expect(await sent()).toEqual([]);
    await set('active');
    await run('2026-06-11T12:00:00Z');
    expect(await sent()).toHaveLength(1);
  });

  it('reaches an owner who sees the project through a team, or as an admin', async () => {
    await scene.leave(scene.member);
    const organizationId = scene.org.id;
    await scene.inOrg(async (t) => {
      const { id: teamId } = await t.team.create({ data: { organizationId, name: 'Core' } });
      await t.teamMember.create({
        data: { organizationId, teamId, membershipId: scene.member.membershipId },
      });
      await t.projectTeam.create({
        data: { organizationId, teamId, projectId: scene.project.id },
      });
    });
    await endsOn('2026-06-10');
    await run('2026-06-11T12:00:00Z');
    await endsOn('2026-06-10', { ownerId: scene.admin.membershipId });
    await run('2026-06-11T12:00:00Z');
    expect(await sent()).toHaveLength(2);
  });
});

describe('a reminder about a finding', () => {
  let lab: Lab;
  let finding: Awaited<ReturnType<Lab['createFinding']>>;
  beforeEach(async () => {
    lab = await createLab(h);
    finding = await lab.createFinding();
  });
  const due = (day: string, data = {}) =>
    lab.inOrg((t) =>
      t.finding.update({ where: { id: finding.id }, data: { dueOn: fromDay(day), ...data } }),
    );
  const runLab = (at: string) => sendReminders(only(lab), log, new Date(at));
  // The scene has a task too, which ends in a week of the real calendar: long after these days.
  const sentHere = () =>
    lab.inOrg((t) => t.notification.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }));
  const kindsHere = async () => (await sentHere()).map(({ kind }) => kind);

  it('comes three days before it is due and when it is overdue, once each', async () => {
    await due('2026-06-10');
    await runLab('2026-06-06T23:59:59Z');
    expect(await sentHere()).toEqual([]);
    await Promise.all(Array.from({ length: 6 }, () => runLab('2026-06-07T00:00:00Z')));
    await runLab('2026-06-10T23:59:59Z');
    expect(await kindsHere()).toEqual(['finding_due_soon']);
    await Promise.all(Array.from({ length: 6 }, () => runLab('2026-06-11T00:00:00Z')));
    await runLab('2026-06-20T00:00:00Z');
    expect(await sentHere()).toMatchObject([
      { kind: 'finding_due_soon', endsOn: fromDay('2026-06-10') },
      {
        kind: 'finding_overdue',
        recipientId: lab.owner.membershipId,
        findingId: finding.id,
        taskId: null,
        actorId: null,
        endsOn: fromDay('2026-06-10'),
      },
    ]);
    expect(log.error).not.toHaveBeenCalled();
  });

  it('follows the calendar of the organization', async () => {
    await lab.inOrg((t) =>
      t.organization.update({ where: { id: lab.org.id }, data: { timeZone: 'Asia/Tokyo' } }),
    );
    await due('2026-06-10');
    await runLab('2026-06-06T14:59:59Z');
    expect(await sentHere()).toEqual([]);
    await runLab('2026-06-06T15:00:00Z');
    await runLab('2026-06-10T14:59:59Z');
    expect(await kindsHere()).toEqual(['finding_due_soon']);
    await runLab('2026-06-10T15:00:00Z');
    expect(await kindsHere()).toEqual(['finding_due_soon', 'finding_overdue']);
  });

  it('starts again with a new due date or a new owner', async () => {
    const at = '2026-06-20T12:00:00Z';
    await due('2026-06-10');
    await runLab(at);
    await due('2026-06-11');
    await runLab(at);
    await due('2026-06-11', { ownerId: lab.tester.membershipId });
    await runLab(at);
    const to = (await sentHere()).map(({ recipientId }) => recipientId);
    expect(to).toEqual([lab.owner.membershipId, lab.owner.membershipId, lab.tester.membershipId]);
  });

  it('never comes for a closed finding, a suspended person or organization', async () => {
    const at = '2026-06-20T12:00:00Z';
    await due('2026-06-10');
    await setMember(h, lab.org, lab.owner, { status: 'suspended' });
    await runLab(at);
    await setMember(h, lab.org, lab.owner, { status: 'active' });
    const account = (status: 'active' | 'suspended') =>
      h.db.accounts.user.update({ where: { id: lab.owner.user.id }, data: { status } });
    await account('suspended');
    await runLab(at);
    await account('active');
    const set = (status: 'active' | 'suspended') =>
      lab.inOrg((t) => t.organization.update({ where: { id: lab.org.id }, data: { status } }));
    await set('suspended');
    await runLab(at);
    await set('active');
    await lab.close(finding);
    await runLab(at);
    expect(await sentHere()).toEqual([]);
  });

  it('also comes while it waits for a retest, without a task, and in an ended project', async () => {
    await due('2026-06-10', { status: 'retest' });
    const alone = await lab.createFinding({ task: null, dueIn: -400 });
    await lab.setProject('completed');
    await runLab('2026-06-20T12:00:00Z');
    expect((await sentHere()).map(({ findingId }) => findingId).sort()).toEqual(
      [finding.id, alone.id].sort(),
    );
  });

  it('is gone for someone who gave the finding away, also for an admin', async () => {
    await due('2026-06-10', { ownerId: lab.admin.membershipId });
    await runLab('2026-06-20T12:00:00Z');
    const seen = async () => {
      const { client } = lab.admin;
      const { body } = await client.call('get', `${lab.base}/notifications`);
      const { unread } = (await client.call('get', `${lab.base}/notifications/unread`)).body;
      return [body.notifications.map((one: { kind: string }) => one.kind), unread];
    };
    expect(await seen()).toEqual([['finding_overdue'], 1]);
    await lab.act(lab.manager, finding, 'edit', { ownerId: lab.owner.membershipId });
    expect(await seen()).toEqual([[], 0]);
  });

  it('is kept as long as the due date stays, and is never sent again', async () => {
    await due('2026-06-10');
    await runLab('2026-06-20T12:00:00Z');
    const [before] = await sentHere();
    const later = new Date(before!.createdAt.getTime() + 91 * 86_400_000);
    await removeOldNotifications(only(lab), log, later);
    await runLab(later.toISOString());
    const mine = async () =>
      (await sentHere()).filter(({ findingId }) => findingId).map(({ id }) => id);
    expect(await mine()).toEqual([before!.id]);
    await due('2099-01-01');
    await removeOldNotifications(only(lab), log, later);
    expect(await mine()).toEqual([]);
  });

  it('shares its batch with the tasks, and all are sent', async () => {
    const many = batch + 200;
    const { assessmentId, systemId } = finding;
    const base = { organizationId: lab.org.id, dueOn: fromDay('2026-06-10') };
    await lab.inOrg((t) =>
      t.finding.createMany({
        data: Array.from({ length: many }, (_, n) => ({
          ...base,
          assessmentId,
          systemId,
          number: 100_000 + n,
          title: `Finding ${n}`,
          severity: 'low' as const,
          ownerId: lab.owner.membershipId,
        })),
      }),
    );
    await lab.inOrg((t) =>
      t.task.update({
        where: { id: lab.task.id },
        data: { startsOn: fromDay('2026-01-01'), endsOn: fromDay('2026-06-10') },
      }),
    );
    const most: number[] = [];
    const db: typeof h.db = {
      ...only(lab),
      forOrganization: async (id, work) => {
        const result = await h.db.forOrganization(id, work);
        most.push(Number(result));
        return result;
      },
    };
    const at = new Date('2026-06-11T12:00:00Z');
    const totals = await Promise.all([sendReminders(db, log, at), sendReminders(db, log, at)]);
    expect(totals[0]! + totals[1]!).toBe(many + 1);
    expect(Math.max(...most)).toBeLessThanOrEqual(batch);
    expect(log.error).not.toHaveBeenCalled();
  });
});

it('removes notifications after 90 days, but never sends the present reminder again', async () => {
  await endsOn('2026-06-10');
  const old = new Date('2026-06-11T12:00:00Z');
  const base = {
    organizationId: scene.org.id,
    recipientId: scene.member.membershipId,
    taskId: scene.task.id,
    createdAt: old,
  };
  await scene.inOrg((t) =>
    t.notification.createMany({
      data: [
        { ...base, kind: 'assigned' },
        { ...base, kind: 'late', endsOn: fromDay('2026-06-05') },
        { ...base, kind: 'late', endsOn: fromDay('2026-06-10') },
      ],
    }),
  );
  await clean('2026-09-09T11:00:00Z');
  expect(await sent()).toHaveLength(3);
  const present = { kind: 'late', endsOn: fromDay('2026-06-10') } as const;
  const { id } = await scene.inOrg((t) => t.notification.findFirstOrThrow({ where: present }));
  await clean('2026-09-09T13:00:00Z');
  await run('2026-09-09T13:00:00Z');
  // The same row, not one that was removed and sent again.
  const left = await scene.inOrg((t) => t.notification.findMany());
  expect(left.map((row) => row.id)).toEqual([id]);
});

it('sends more than one batch, each in a transaction of its own, also from two jobs', async () => {
  const many = 2 * batch + 300;
  await scene.inOrg((t) =>
    t.task.createMany({
      data: Array.from({ length: many - 1 }, (_, i) => ({
        organizationId: scene.org.id,
        projectId: scene.project.id,
        title: `Task ${i}`,
        ownerId: scene.member.membershipId,
        startsOn: fromDay('2026-01-01'),
        endsOn: fromDay('2026-06-10'),
      })),
    }),
  );
  await endsOn('2026-06-10');
  const most: number[] = [];
  const db: typeof h.db = {
    ...only(scene),
    forOrganization: async (id, work) => {
      const result = await h.db.forOrganization(id, work);
      most.push(Number(result));
      return result;
    },
  };
  const at = new Date('2026-06-11T12:00:00Z');
  const totals = await Promise.all([sendReminders(db, log, at), sendReminders(db, log, at)]);
  expect(totals[0]! + totals[1]!).toBe(many);
  expect(Math.max(...most)).toBeLessThanOrEqual(batch);
  expect(await sent()).toHaveLength(many);

  // Old ones go the same way.
  await scene.inOrg((t) => t.task.updateMany({ data: { endsOn: fromDay('2030-01-01') } }));
  await clean('2027-12-01T12:00:00Z');
  expect(await sent()).toEqual([]);
  expect(log.error).not.toHaveBeenCalled();
});

it('stops between organizations when the API is stopped', async () => {
  const other = await createScene(h);
  const stop = new AbortController();
  let visited = 0;
  const db: typeof h.db = {
    ...only(other, scene),
    forOrganization: async () => {
      visited++;
      stop.abort();
      return 0 as never;
    },
  };
  await sendReminders(db, log, new Date(), stop.signal);
  expect(visited).toBe(1);
});

it('goes on with the others when one organization fails', async () => {
  const other = await createScene(h);
  await endsOn('2026-06-10');
  const db: typeof h.db = {
    ...only(other, scene),
    forOrganization: (id, work) =>
      id === other.org.id ? Promise.reject(new Error('broken')) : h.db.forOrganization(id, work),
  };
  await sendReminders(db, log, new Date('2026-06-11T12:00:00Z'));
  expect(await sent()).toHaveLength(1);
  expect(log.error).toHaveBeenCalledTimes(1);
});

it('looks every minute, with one short transaction when there is nothing to send', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  try {
    let looks = 0;
    const work: string[] = [];
    const db: typeof h.db = {
      ...h.db,
      forPlatform: async () => {
        looks++;
        return [{ id: scene.org.id, timeZone: 'UTC' }] as never;
      },
      forOrganization: async (_, run) => {
        const t = {
          $executeRaw: async (sql: TemplateStringsArray) => {
            work.push(/insert|delete/.exec(sql.join(''))![0]);
            return 0;
          },
        };
        work.push('transaction');
        return run(t as never);
      },
    };
    const look = ['transaction', 'insert', 'insert'];
    const stop = startReminders(db, log);
    await vi.advanceTimersByTimeAsync(0);
    // Old ones are removed on the first look, and then once an hour.
    expect(work.splice(0)).toEqual([...look, 'transaction', 'delete']);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(work).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(work.splice(0)).toEqual(look);
    await vi.advanceTimersByTimeAsync(59 * 60_000);
    expect(work.filter((one) => one === 'delete')).toHaveLength(1);
    expect(work.filter((one) => one === 'insert')).toHaveLength(2 * 59);
    expect(looks).toBe(61 + 2);
    await stop();
  } finally {
    vi.useRealTimers();
  }
});

it('runs at once and on a timer, and waits for the running job when stopped', async () => {
  let runs = 0;
  const db: typeof h.db = {
    ...h.db,
    forPlatform: async () => {
      runs++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return [] as never;
    },
  };
  const stop = startReminders(db, log, 5);
  await vi.waitFor(() => expect(runs).toBeGreaterThan(2));
  await stop();
  const before = runs;
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect(runs).toBe(before);
});
