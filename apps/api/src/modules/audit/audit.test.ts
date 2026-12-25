import type { AuditEvent } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { type Person, setMember } from '../organizations/testing';
import { createScene, type Scene } from '../tasks/testing';

const h = createHarness();
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
});
afterAll(() => h.close());

const get = (by: Person, query: Record<string, string> = {}) =>
  by.client.call('get', `${scene.base}/audit?${new URLSearchParams(query)}`);
const list = async (by: Person, query?: Record<string, string>) => {
  const res = await get(by, query);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.events as AuditEvent[];
};
const actions = async (by: Person, query?: Record<string, string>) =>
  (await list(by, query)).map((event) => event.action);

/** Written by the owner of the database, because the API's user cannot choose the time. */
const record = (data: {
  action: string;
  recordType: string;
  recordId: string;
  actor?: Person;
  at?: string;
  changes?: object;
  reason?: string;
}) => {
  const { actor = scene.admin, at, ...rest } = data;
  return h.ownerDb.forOrganization(scene.org.id, (t) =>
    t.auditEvent.create({
      data: {
        organizationId: scene.org.id,
        actorId: actor.membershipId,
        actorName: actor.user.name,
        requestId: 'x',
        ...rest,
        ...(at && { at: new Date(at) }),
      },
    }),
  );
};

/** One event of every kind, in and out of the project the manager and the member can see. */
async function everyKind() {
  const hidden = await h.createProject(scene.org, scene.otherManager, [scene.otherMember]);
  const hiddenTask = await h.createTask(scene.org, hidden, scene.otherMember, { title: 'Hidden' });
  const team = await scene.inOrg((t) =>
    t.team.create({ data: { organizationId: scene.org.id, name: 'Core' } }),
  );
  const rows = [
    ['organization.updated', 'organization', scene.org.id],
    ['member.role_changed', 'member', scene.colleague.membershipId],
    ['invitation.sent', 'invitation', crypto.randomUUID()],
    ['team.created', 'team', team.id],
    ['project.updated', 'project', scene.project.id],
    ['task.updated', 'task', scene.task.id],
    ['project.hidden', 'project', hidden.id],
    ['task.hidden', 'task', hiddenTask.id],
  ] as const;
  for (const [action, recordType, recordId] of rows) await record({ action, recordType, recordId });
  return { hidden, hiddenTask, team };
}

describe('who sees what', () => {
  it('an admin sees everything, a manager their projects, a member only themself', async () => {
    const { hidden } = await everyKind();
    await record({
      action: 'comment.added',
      recordType: 'task',
      recordId: scene.task.id,
      actor: scene.member,
    });

    expect(await list(scene.admin)).toHaveLength(9);
    expect((await actions(scene.manager)).sort()).toEqual([
      'comment.added',
      'project.updated',
      'task.updated',
    ]);
    expect(await actions(scene.member)).toEqual(['comment.added']);
    expect(await actions(scene.colleague)).toEqual([]);
    expect((await actions(scene.otherManager)).sort()).toEqual(['project.hidden', 'task.hidden']);

    // No filter opens anything.
    for (const query of [
      { project: hidden.slug },
      { record: hidden.id },
      { actor: scene.admin.membershipId, project: hidden.slug },
    ] as Record<string, string>[]) {
      expect(await actions(scene.manager, query)).toEqual([]);
      expect(await actions(scene.member, query)).toEqual([]);
    }
    expect(await actions(scene.member, { actor: scene.admin.membershipId })).toEqual([]);
  });

  it("does not show a manager their own events outside their projects, or another's team", async () => {
    const { team } = await everyKind();
    await record({
      action: 'team.renamed',
      recordType: 'team',
      recordId: team.id,
      actor: scene.manager,
    });
    expect(await actions(scene.manager, { actor: 'me' })).toEqual([]);
    expect(await actions(scene.manager, { kind: 'team' })).toEqual([]);
  });

  it('follows access and role from one request to the next', async () => {
    await everyKind();
    expect(await actions(scene.manager)).toHaveLength(2);
    await scene.leave(scene.manager);
    expect(await actions(scene.manager)).toEqual([]);
    await setMember(h, scene.org, scene.manager, { role: 'admin' });
    expect(await actions(scene.manager)).toHaveLength(8);
    await setMember(h, scene.org, scene.manager, { role: 'member' });
    expect(await actions(scene.manager)).toEqual([]);
  });

  it('includes projects seen through a team', async () => {
    const { hidden, team } = await everyKind();
    const organizationId = scene.org.id;
    await scene.inOrg(async (t) => {
      await t.teamMember.create({
        data: { organizationId, teamId: team.id, membershipId: scene.manager.membershipId },
      });
      await t.projectTeam.create({
        data: { organizationId, teamId: team.id, projectId: hidden.id },
      });
    });
    expect(await actions(scene.manager, { project: hidden.slug })).toHaveLength(2);
  });
});

describe('names', () => {
  it('are those of today', async () => {
    const { hidden } = await everyKind();
    const all = new Map((await list(scene.admin)).map((event) => [event.action, event.record]));
    const project = { slug: scene.project.slug, name: scene.project.name };
    expect(all.get('organization.updated')).toMatchObject({ name: scene.org.name, project: null });
    expect(all.get('member.role_changed')).toMatchObject({ name: scene.colleague.user.name });
    expect(all.get('invitation.sent')).toMatchObject({ kind: 'invitation', name: null });
    expect(all.get('team.created')).toMatchObject({ name: 'Core', project: null });
    expect(all.get('project.updated')).toMatchObject({ name: scene.project.name, project });
    expect(all.get('task.updated')).toMatchObject({ name: 'Sample task', project });
    expect(all.get('task.hidden')).toMatchObject({ project: { slug: hidden.slug } });
  });

  it('and changes are left out of what a member did in a project they have left', async () => {
    await record({
      action: 'task.updated',
      recordType: 'task',
      recordId: scene.task.id,
      actor: scene.member,
      changes: { title: { from: 'Secret old', to: 'Secret new' } },
      reason: 'Secret reason',
    });
    expect((await list(scene.member))[0]).toMatchObject({
      record: { name: 'Sample task' },
      changes: { title: { from: 'Secret old' } },
      reason: 'Secret reason',
    });

    await scene.leave(scene.member);
    const res = await get(scene.member);
    expect(res.body.events[0]).toMatchObject({
      action: 'task.updated',
      record: { id: scene.task.id, name: null, project: null },
      changes: {},
      reason: null,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/Secret|Sample task/);
  });

  it('of invited people stay with the admins, also when an admin becomes a member', async () => {
    const email = 'guest@halden.example';
    const sent = await scene.admin.client.call('post', `${scene.base}/invitations`, {
      email,
      role: 'member',
    });
    expect(sent.status).toBe(200);
    expect((await list(scene.admin))[0]!.record).toMatchObject({ kind: 'invitation', name: email });

    await setMember(h, scene.org, scene.admin, { role: 'member' });
    const res = await get(scene.admin);
    expect(res.body.events).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain(email);
  });

  it('of someone suspended are hidden from a member, as in the list of people', async () => {
    const about = { recordType: 'member', recordId: scene.colleague.membershipId };
    await record({ action: 'member.suspended', ...about, actor: scene.member });
    await setMember(h, scene.org, scene.colleague, { status: 'suspended' });
    expect((await list(scene.member))[0]!.record.name).toBeNull();
    expect((await list(scene.admin))[0]!.record.name).toBe(scene.colleague.user.name);
  });
});

describe('filters', () => {
  it('work alone and together', async () => {
    await everyKind();
    const about = { recordType: 'task', recordId: scene.task.id };
    await record({ action: 'task.mine', ...about, actor: scene.member });
    const actor = scene.member.membershipId;

    expect(await actions(scene.admin, { actor })).toEqual(['task.mine']);
    expect(await actions(scene.admin, { actor: 'me' })).toHaveLength(8);
    expect(await actions(scene.admin, { kind: 'team' })).toEqual(['team.created']);
    expect(await actions(scene.admin, { project: scene.project.slug })).toHaveLength(3);
    expect(await actions(scene.admin, { record: scene.task.id })).toHaveLength(2);
    expect(await actions(scene.admin, { record: scene.task.id, actor })).toEqual(['task.mine']);
    expect(await actions(scene.admin, { kind: 'project', actor })).toEqual([]);
    expect(await actions(scene.manager, { actor, kind: 'task' })).toEqual(['task.mine']);
    expect(await actions(scene.admin, { actor: crypto.randomUUID() })).toEqual([]);
    expect(await actions(scene.admin, { project: 'no-such-project' })).toEqual([]);
  });

  it("count days in the organization's time zone, with both ends included", async () => {
    await scene.inOrg((t) =>
      t.organization.update({ where: { id: scene.org.id }, data: { timeZone: 'Asia/Tokyo' } }),
    );
    const about = { recordType: 'task', recordId: scene.task.id };
    // Midnight in Tokyo is 15:00 UTC the day before.
    await record({ action: 'before', ...about, at: '2026-03-09T14:59:59.999Z' });
    await record({ action: 'first', ...about, at: '2026-03-09T15:00:00.000Z' });
    await record({ action: 'last', ...about, at: '2026-03-10T14:59:59.999Z' });
    await record({ action: 'after', ...about, at: '2026-03-10T15:00:00.000Z' });

    const day = '2026-03-10';
    expect(await actions(scene.admin, { from: day, to: day })).toEqual(['last', 'first']);
    expect(await actions(scene.admin, { from: day })).toEqual(['after', 'last', 'first']);
    expect(await actions(scene.admin, { to: day })).toEqual(['last', 'first', 'before']);
    expect(await actions(scene.admin, { to: '9999-12-31' })).toHaveLength(4);
    expect(await actions(scene.admin, { from: '0001-01-01' })).toHaveLength(4);
  });

  it.each<Record<string, string>>([
    { from: '2026-03-10', to: '2026-03-09' },
    { from: 'yesterday' },
    { kind: 'nothing' },
    { actor: 'you' },
    { record: 'x' },
    { organization: 'x' },
    { cursor: 'made-up' },
  ])('refuse %o', async (query) => expect((await get(scene.admin, query)).status).toBe(400));
});

it('finds the events of one person with an index, because the trail only grows', async () => {
  // With a handful of events every index is as good as another. These are never saved.
  const undone = new Error('undone');
  let plan: unknown;
  await scene
    .inOrg(async (t) => {
      await t.$executeRaw`
        insert into audit_event
          (id, organization_id, actor_id, actor_name, action, record_type, record_id, changes, request_id)
        select gen_random_uuid(), ${scene.org.id}::uuid, ${scene.admin.membershipId}::uuid, 'Admin',
          'event.many', 'task', ${scene.task.id}::uuid, '{}', 'test'
        from generate_series(1, 3000)`;
      plan = await t.$queryRaw`
        explain select id from audit_event
        where organization_id = ${scene.org.id}::uuid
          and actor_id = ${scene.member.membershipId}::uuid
        order by at desc, id desc limit 51`;
      throw undone;
    })
    .catch((error: unknown) => expect(error).toBe(undone));
  expect(JSON.stringify(plan)).toContain('audit_event_organization_id_actor_id_at_idx');
});

it('comes in pages that neither repeat nor skip events of the same moment', async () => {
  const about = { recordType: 'task', recordId: scene.task.id };
  for (let i = 0; i < 7; i++)
    await record({ action: `event.${i}`, ...about, at: '2026-03-10T10:00:00.000Z' });
  const seen: string[] = [];
  let cursor: string | null = '';
  while (cursor !== null) {
    const res = await get(scene.manager, { limit: '3', ...(cursor && { cursor }) });
    expect(res.status).toBe(200);
    seen.push(...(res.body.events as AuditEvent[]).map((event) => event.action));
    cursor = res.body.next as string | null;
  }
  expect(seen).toHaveLength(7);
  expect(new Set(seen).size).toBe(7);
});
