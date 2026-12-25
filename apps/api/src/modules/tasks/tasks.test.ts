import type { TaskStatus } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { fromDay, toDay } from '../../core/dates';
import { auditOf, type Person, setMember, withBrokenAudit } from '../organizations/testing';
import { createTeamOf, giveTeam, refusal, replaced } from '../projects/testing';
import { createScene, type Scene } from './testing';

const h = createHarness();
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
});
afterAll(() => h.close());

const valid = () => ({
  title: 'Rotate the signing keys',
  ownerId: scene.member.membershipId,
  startsOn: '2026-05-04',
  endsOn: '2026-05-08',
});
const create = (body: object = {}, by: Person = scene.manager) =>
  by.client.call('post', `${scene.base}/projects/${scene.project.slug}/tasks`, {
    ...valid(),
    ...body,
  });
const edit = (body: object, by: Person = scene.manager) =>
  by.client.call('patch', scene.url, { version: 1, ...body });
const move = (status: string, version = 1, by: Person = scene.member) =>
  by.client.call('post', `${scene.url}/status`, { status, version });
const badOwner = { ownerId: 'Choose someone who can see this project.' };
const wrongOrder = { endsOn: 'The end date must not be before the start date.' };

describe('creating', () => {
  it('saves the task and records who made it', async () => {
    const description = '  # Why\n\n<script>alert(1)</script> \\ "quoted" 🔑\tend';
    const res = await create({ description, priority: 'high' });
    expect(res.body).toEqual({
      id: expect.any(String),
      project: { slug: scene.project.slug, name: scene.project.name, status: 'active' },
      title: 'Rotate the signing keys',
      description: description.trim(),
      owner: { id: scene.member.membershipId, name: scene.member.user.name, active: true },
      status: 'todo',
      priority: 'high',
      startsOn: '2026-05-04',
      endsOn: '2026-05-08',
      late: expect.any(Boolean),
      doneAt: null,
      findings: { open: 0, worst: null, conflictOn: null },
      version: 1,
    });
    const read = await scene.member.client.call('get', `${scene.base}/tasks/${res.body.id}`);
    expect(read.body).toEqual(res.body);

    const events = await auditOf(h, scene.org);
    expect(events).toMatchObject([
      {
        action: 'task.created',
        recordType: 'task',
        recordId: res.body.id,
        actorId: scene.manager.membershipId,
        actorName: scene.manager.user.name,
      },
    ]);
    expect(events[0]!.changes).toEqual({
      title: { from: null, to: 'Rotate the signing keys' },
      owner: replaced([], [scene.member]),
      priority: { from: null, to: 'high' },
      startsOn: { from: null, to: '2026-05-04' },
      endsOn: { from: null, to: '2026-05-08' },
    });
  });

  it('refuses an end before the start, and allows one day', async () => {
    const res = await create({ startsOn: '2026-05-09' });
    expect([res.status, res.body.error.fields]).toEqual([400, wrongOrder]);
    expect((await create({ startsOn: '2026-05-08' })).status).toBe(200);
  });

  it('refuses the year 0, which PostgreSQL does not have', async () => {
    const res = await create({ startsOn: '0000-01-01', endsOn: '0000-01-01' });
    expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['startsOn', 'endsOn']]);
    expect((await edit({ startsOn: '0000-01-01' })).status).toBe(400);
  });

  it('accepts ids in capitals', async () => {
    const ownerId = scene.member.membershipId.toUpperCase();
    expect((await create({ ownerId })).body.owner.id).toBe(scene.member.membershipId);
    // Still the same owner, so nothing changes.
    expect((await edit({ ownerId })).body.version).toBe(1);
  });

  it.each([
    { organizationId: crypto.randomUUID() },
    { projectId: crypto.randomUUID() },
    { status: 'done' },
    { doneAt: '2026-01-01T00:00:00Z' },
  ])('rejects %o in the body', async (extra) => {
    expect((await create(extra)).status).toBe(400);
  });

  it('is undone when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${scene.org.id}'`, () => create());
    expect(res.status).toBe(500);
    expect(await scene.inOrg((t) => t.task.count())).toBe(1);
  });

  it('stops when the project is completed meanwhile', async () => {
    const [res] = await scene.allAtOnce([() => create()], (t) =>
      t.project.update({ where: { id: scene.project.id }, data: { status: 'completed' } }),
    );
    expect(refusal(res!)).toEqual([409, 'PROJECT_NOT_ACTIVE']);
  });
});

describe('choosing an owner', () => {
  it('gives the same answer for everyone who cannot see the project', async () => {
    const foreign = await createScene(h);
    await setMember(h, scene.org, scene.colleague, { status: 'suspended' });
    const answers = [];
    for (const ownerId of [
      scene.otherMember.membershipId,
      scene.otherManager.membershipId,
      scene.colleague.membershipId,
      foreign.member.membershipId,
      foreign.admin.membershipId,
      crypto.randomUUID(),
    ])
      for (const res of [await create({ ownerId }), await edit({ ownerId })])
        answers.push({ status: res.status, ...res.body.error, requestId: 0 });
    expect(answers[0]).toMatchObject({ status: 400, fields: badOwner });
    for (const answer of answers) expect(answer).toEqual(answers[0]);
    expect(await auditOf(h, scene.org)).toEqual([]);
  });

  it('allows an admin who is not a member of the project', async () => {
    expect((await create({ ownerId: scene.admin.membershipId })).body.owner.active).toBe(true);
  });

  it.each(['create', 'edit'])('stops when that person leaves meanwhile, on %s', async (how) => {
    const ownerId = scene.colleague.membershipId;
    const [res] = await scene.allAtOnce(
      [() => (how === 'create' ? create({ ownerId }) : edit({ ownerId }))],
      (t) => t.projectMember.deleteMany({ where: { membershipId: ownerId } }),
    );
    expect([res!.status, res!.body.error.fields]).toEqual([400, badOwner]);
  });

  it.each(['leaves the project', 'is suspended'])(
    'keeps an owner who %s, and other fields can still be edited',
    async (how) => {
      if (how === 'is suspended')
        await setMember(h, scene.org, scene.member, { status: 'suspended' });
      else await scene.leave(scene.member);
      const owner = {
        id: scene.member.membershipId,
        name: scene.member.user.name,
        active: false,
      };
      expect((await scene.manager.client.call('get', scene.url)).body.owner).toEqual(owner);
      const list = await scene.manager.client.call('get', `${scene.base}/tasks`);
      expect(list.body.tasks[0].owner).toEqual(owner);

      const title = await edit({ title: 'Renamed' });
      expect([title.status, title.body.owner]).toEqual([200, owner]);
      // A form sends every field, so the same owner again is not a new choice.
      const all = await edit({ title: 'Again', ownerId: owner.id, version: 2 });
      expect([all.status, all.body.owner]).toEqual([200, owner]);

      const away = await edit({ ownerId: scene.colleague.membershipId, version: 3 });
      expect(away.body.owner).toMatchObject({ id: scene.colleague.membershipId, active: true });
      const back = await edit({ ownerId: owner.id, version: 4 });
      expect([back.status, back.body.error.fields]).toEqual([400, badOwner]);
    },
  );
});

it('calls an owner active exactly when they could be chosen', async () => {
  const { org, project } = scene;
  const people = {
    admin: scene.admin,
    direct: scene.colleague,
    'through a team': await h.createPerson(org),
    'in a team without the project': await h.createPerson(org),
    'in another project': scene.otherMember,
    'suspended here': await h.createPerson(org, 'admin'),
    'suspended everywhere': await h.createPerson(org, 'admin'),
  };
  await h.createProject(org, scene.otherManager, [people['in another project']]);
  await setMember(h, org, people['suspended here'], { status: 'suspended' });
  await h.db.accounts.user.update({
    where: { id: people['suspended everywhere'].user.id },
    data: { status: 'suspended' },
  });
  const team = await createTeamOf(h, org, [people['through a team']]);
  await giveTeam(h, org, project.id, team.id);
  await createTeamOf(h, org, [people['in a team without the project']]);

  const active: Record<string, boolean> = {};
  for (const [how, person] of Object.entries(people)) {
    const task = await h.createTask(org, project, person);
    const url = `${scene.base}/tasks/${task.id}`;
    active[how] = (await scene.manager.client.call('get', url)).body.owner.active;
    const chosen = await create({ ownerId: person.membershipId });
    expect([how, chosen.status]).toEqual([how, active[how] ? 200 : 400]);
  }
  expect(active).toEqual({
    admin: true,
    direct: true,
    'through a team': true,
    'in a team without the project': false,
    'in another project': false,
    'suspended here': false,
    'suspended everywhere': false,
  });
});

describe('editing', () => {
  it('saves every field and records names, without the description', async () => {
    const res = await edit({
      title: 'New title',
      description: 'Secret plan',
      ownerId: scene.colleague.membershipId,
      priority: 'urgent',
      startsOn: '2026-05-04',
      endsOn: '2026-05-08',
    });
    expect(res.body).toMatchObject({
      title: 'New title',
      description: 'Secret plan',
      owner: { id: scene.colleague.membershipId },
      priority: 'urgent',
      startsOn: '2026-05-04',
      endsOn: '2026-05-08',
      version: 2,
    });
    const events = await auditOf(h, scene.org);
    expect(events).toMatchObject([
      { action: 'task.updated', recordId: scene.task.id, actorId: scene.manager.membershipId },
    ]);
    expect(events[0]!.changes).toEqual({
      title: { from: 'Sample task', to: 'New title' },
      description: { from: null, to: null },
      owner: replaced([scene.member], [scene.colleague]),
      priority: { from: 'normal', to: 'urgent' },
      startsOn: { from: toDay(scene.task.startsOn), to: '2026-05-04' },
      endsOn: { from: toDay(scene.task.endsOn), to: '2026-05-08' },
    });
    expect(JSON.stringify(events)).not.toContain('Secret plan');
  });

  it('leaves out of the record what stayed the same', async () => {
    await edit({ title: 'New title', priority: 'normal', ownerId: scene.member.membershipId });
    const [event] = await auditOf(h, scene.org);
    expect(Object.keys(event!.changes as object)).toEqual(['title']);
  });

  it('writes nothing when nothing changes', async () => {
    const same = { title: 'Sample task', description: '', ownerId: scene.member.membershipId };
    for (const body of [{}, same]) {
      const res = await edit(body);
      expect([res.status, res.body.version]).toEqual([200, 1]);
    }
    expect((await scene.taskNow()).updatedAt).toEqual(scene.task.updatedAt);
    expect(await auditOf(h, scene.org)).toEqual([]);
  });

  it('checks the dates also when only one is sent', async () => {
    const before = toDay(new Date(scene.task.startsOn.getTime() - 86_400_000));
    const after = toDay(new Date(scene.task.endsOn.getTime() + 86_400_000));
    for (const body of [{ endsOn: before }, { startsOn: after }]) {
      const res = await edit(body);
      expect([res.status, res.body.error.fields]).toEqual([400, wrongOrder]);
    }
    expect((await edit({ startsOn: after, endsOn: after })).status).toBe(200);
  });

  it('refuses an old version', async () => {
    await edit({ title: 'First' });
    expect(refusal(await edit({ title: 'Second' }))).toEqual([409, 'CHANGED_MEANWHILE']);
    expect((await scene.taskNow()).title).toBe('First');
  });

  it('lets one of two parallel edits win, and tells the other', async () => {
    const both = await scene.allAtOnce([
      () => edit({ title: 'One' }),
      () => edit({ priority: 'high' }, scene.admin),
    ]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    expect((await scene.taskNow()).version).toBe(2);
    expect(await auditOf(h, scene.org)).toHaveLength(1);
  });

  it.each([{ status: 'done' }, { projectId: crypto.randomUUID() }, { version: undefined }])(
    'rejects %o in the body',
    async (extra) => {
      expect((await edit({ title: 'X', ...extra })).status).toBe(400);
    },
  );

  it.each([
    ['is demoted', { role: 'member' } as const, 403],
    ['is suspended', { status: 'suspended' } as const, 404],
  ])('stops when the caller %s meanwhile', async (_how, data, status) => {
    const [res] = await scene.allAtOnce([() => edit({ title: 'Too late' })], (t) =>
      t.membership.update({ where: { id: scene.manager.membershipId }, data }),
    );
    expect(res!.status).toBe(status);
    expect((await scene.taskNow()).title).toBe('Sample task');
  });

  it('is undone when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${scene.org.id}'`, () =>
      edit({ title: 'Never saved' }),
    );
    expect(res.status).toBe(500);
    expect(await scene.taskNow()).toMatchObject({ title: 'Sample task', version: 1 });
  });
});

describe('changing the status', () => {
  const steps: Record<TaskStatus, TaskStatus[]> = {
    todo: ['in_progress'],
    in_progress: ['in_review', 'todo'],
    in_review: ['done', 'in_progress'],
    done: ['in_progress'],
  };
  const all = Object.keys(steps) as TaskStatus[];
  const pairs = all.flatMap((from) => all.map((to) => [from, to] as const));

  it.each(pairs)('from %s to %s', async (from, to) => {
    const task = await h.createTask(scene.org, scene.project, scene.member, { status: from });
    const res = await scene.member.client.call('post', `${scene.base}/tasks/${task.id}/status`, {
      status: to,
      version: 1,
    });
    const events = await auditOf(h, scene.org);
    if (!steps[from].includes(to)) {
      expect(refusal(res)).toEqual([409, 'WRONG_STATUS_STEP']);
      expect(events).toEqual([]);
      return;
    }
    expect([res.status, res.body.status, res.body.version]).toEqual([200, to, 2]);
    expect(res.body.doneAt === null).toBe(to !== 'done');
    expect(events).toMatchObject([
      {
        action: 'task.status_changed',
        recordType: 'task',
        recordId: task.id,
        actorId: scene.member.membershipId,
        changes: { status: { from, to } },
      },
    ]);
  });

  it('says which steps are possible', async () => {
    expect((await move('done')).body.error.message).toBe(
      'This task is To do. It can only move to In progress.',
    );
    await move('in_progress');
    expect((await move('done', 2)).body.error.message).toBe(
      'This task is In progress. It can only move to In review or To do.',
    );
  });

  it('sets the time when it is done and clears it when it is reopened', async () => {
    await move('in_progress');
    await move('in_review', 2);
    const started = Date.now();
    const done = await move('done', 3);
    expect(Math.abs(Date.parse(done.body.doneAt) - started)).toBeLessThan(5_000);
    expect((await move('in_progress', 4)).body).toMatchObject({ doneAt: null, version: 5 });
  });

  it('refuses an old version', async () => {
    await move('in_progress');
    expect(refusal(await move('in_review'))).toEqual([409, 'CHANGED_MEANWHILE']);
  });

  it('lets one of two parallel changes win, also against an edit', async () => {
    const both = await scene.allAtOnce([
      () => move('in_progress'),
      () => move('in_progress', 1, scene.manager),
      () => edit({ title: 'Meanwhile' }),
    ]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 409, 409]);
    expect((await scene.taskNow()).version).toBe(2);
    expect(await auditOf(h, scene.org)).toHaveLength(1);
  });

  it('follows the owner: the old one may not, the new one may', async () => {
    await edit({ ownerId: scene.colleague.membershipId });
    expect((await move('in_progress', 2)).status).toBe(403);
    expect((await move('in_progress', 2, scene.colleague)).status).toBe(200);
  });

  it('is 403 when the task gets another owner meanwhile', async () => {
    const [res] = await scene.allAtOnce([() => move('in_progress')], (t) =>
      t.task.update({
        where: { id: scene.task.id },
        data: { ownerId: scene.colleague.membershipId },
      }),
    );
    expect(res!.status).toBe(403);
  });

  it('is undone when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${scene.org.id}'`, () =>
      move('in_progress'),
    );
    expect(res.status).toBe(500);
    expect(await scene.taskNow()).toMatchObject({ status: 'todo', version: 1 });
  });
});

it('never logs a title, a description or a comment', async () => {
  const secret = `secret-${crypto.randomUUID()}`;
  await create({ title: secret, description: secret });
  await edit({ title: secret, description: secret });
  await edit({ title: secret, ownerId: 'not an id' });
  await scene.member.client.call('post', `${scene.url}/comments`, { body: secret });
  await scene.member.client.call('get', `${scene.base}/tasks?search=${secret}`);
  await withBrokenAudit(`organization_id = '${scene.org.id}'`, () => create({ title: secret }));
  expect(h.logs.join('')).toContain('unexpected error');
  expect(h.logs.join('')).not.toContain(secret);
});

it('stores the day that was sent', async () => {
  const { body } = await create();
  const row = await scene.inOrg((t) => t.task.findUniqueOrThrow({ where: { id: body.id } }));
  expect([row.startsOn, row.endsOn]).toEqual([fromDay('2026-05-04'), fromDay('2026-05-08')]);
});
