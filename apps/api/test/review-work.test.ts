import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type Person, setMember, withOwner } from '../src/modules/organizations/testing';
import {
  createTeamOf,
  eventsOf,
  giveTeam,
  refusal,
  whileLocked,
} from '../src/modules/projects/testing';
import { createScene, type Scene } from '../src/modules/tasks/testing';
import { createHarness } from './harness';

/** What the security review of Milestone 2 found. Each of these worked before it was fixed. */
const h = createHarness();
let scene: Scene;
beforeEach(async () => {
  scene = await createScene(h);
});
afterAll(() => h.close());

const history = async (by: Person) =>
  (await by.client.call('get', `${scene.url}/history`)).body.events;

it('keeps the team and task lists working with as many teams as there can be', async () => {
  const { org, manager, base, task } = scene;
  await withOwner(async (owner) => {
    await owner.query(
      `with people as (
         insert into "user" (id, email, name, updated_at)
         select gen_random_uuid(), gen_random_uuid() || '@halden.example', 'Person ' || n, now()
         from generate_series(1, 210) n returning id)
       insert into membership (id, organization_id, user_id, role, updated_at)
       select gen_random_uuid(), $1, id, 'member', now() from people`,
      [org.id],
    );
    await owner.query(
      `insert into team (id, organization_id, name, updated_at)
       select gen_random_uuid(), $1, 'Team ' || n, now() from generate_series(1, 199) n`,
      [org.id],
    );
    await owner.query(
      `insert into team_member (organization_id, team_id, membership_id)
       select $1, t.id, m.id from team t cross join
         (select id from membership where organization_id = $1 and id <> $2 order by id limit 200) m
       where t.organization_id = $1`,
      [org.id, manager.membershipId],
    );
  });
  const ids = async (query: string) =>
    (await withOwner((owner) => owner.query<{ id: string }>(query, [org.id]))).rows.map(
      (row) => row.id,
    );

  const create = () => manager.client.call('post', `${base}/teams`, { name: 'One more' });
  const both = await Promise.all([create(), create()]);
  expect(both.map(refusal).sort()).toEqual([
    [200, undefined],
    [409, 'TOO_MANY_TEAMS'],
  ]);

  const { status, body } = await manager.client.call('get', `${base}/teams`);
  expect(status).toBe(200);
  expect(body.teams).toHaveLength(200);
  const sizes = body.teams.map((row: { members: unknown[] }) => row.members.length);
  expect(new Set(sizes)).toEqual(new Set([200, 1]));
  const tasks = await manager.client.call('get', `${base}/tasks?limit=100`);
  expect([tasks.status, tasks.body.tasks[0].id]).toEqual([200, task.id]);

  const mine = both.find((res) => res.status === 200)!.body.id;
  const people = await ids(
    `select id from membership where organization_id = $1 and status = 'active' order by id limit 201`,
  );
  const add = (some: string[]) =>
    manager.client.call('post', `${base}/teams/${mine}/members`, { add: some });
  expect((await add(people.slice(0, 100))).status).toBe(200);
  expect(refusal(await add(people.slice(100, 201)))).toEqual([400, 'INVALID']);
  expect((await add(people.slice(100, 195))).status).toBe(200);
  expect(refusal(await add(people.slice(195, 201)))).toEqual([409, 'TEAM_FULL']);
}, 60_000);

describe('history', () => {
  it('shows who used the name of someone else', async () => {
    const { member, manager, colleague } = scene;
    const rename = (name: string) => member.client.call('patch', '/me', { name });
    expect((await rename(manager.user.name)).status).toBe(200);
    await member.client.call('post', `${scene.url}/status`, { status: 'in_progress', version: 1 });
    expect((await rename(member.user.name)).status).toBe(200);
    expect(await history(colleague)).toMatchObject([
      { actor: manager.user.name, actorNow: member.user.name },
    ]);
  });

  it('knows people and comments by their id', async () => {
    const { member, manager, colleague, org, task } = scene;
    const { body } = await member.client.call('post', `${scene.url}/comments`, { body: 'Hello' });
    await member.client.call('delete', `${scene.base}/comments/${body.id}`);
    await manager.client.call('patch', scene.url, { ownerId: colleague.membershipId, version: 1 });
    const events = await eventsOf(h, org, task.id);
    expect(events.map(({ action, changes }) => [action, changes])).toEqual([
      ['comment.added', { commentId: body.id }],
      ['comment.deleted', { commentId: body.id }],
      [
        'task.updated',
        {
          owner: expect.objectContaining({
            fromIds: [member.membershipId],
            toIds: [colleague.membershipId],
          }),
        },
      ],
    ]);
  });
});

/** Every kind of change to work, as one person who may do all of them. */
const changes = (by: Person) => {
  const project = `${scene.base}/projects/${scene.project.slug}`;
  const { membershipId } = scene.manager;
  return [
    () => by.client.call('post', `${scene.base}/teams`, { name: 'Late' }),
    () => by.client.call('post', `${scene.base}/projects`, { name: 'Late', leadId: membershipId }),
    () => by.client.call('patch', project, { name: 'Late', version: 1 }),
    () =>
      by.client.call('post', `${project}/access`, { addMembers: [scene.otherMember.membershipId] }),
    () => by.client.call('post', `${project}/status`, { status: 'completed', version: 1 }),
    () =>
      by.client.call('post', `${project}/tasks`, {
        title: 'Late',
        ownerId: scene.member.membershipId,
        startsOn: '2026-01-01',
        endsOn: '2026-01-02',
      }),
    () => by.client.call('patch', scene.url, { title: 'Late', version: 1 }),
    () => by.client.call('post', `${scene.url}/status`, { status: 'in_progress', version: 1 }),
    () => by.client.call('post', `${scene.url}/comments`, { body: 'Late' }),
  ];
};

describe('a change that waits while an admin acts', () => {
  const eventCount = () => scene.inOrg((t) => t.auditEvent.count());

  it('is refused when its sender was suspended', async () => {
    const before = await eventCount();
    const answers = await whileLocked(
      h,
      scene.org,
      'organization',
      scene.org.id,
      changes(scene.manager),
      (t) =>
        t.membership.update({
          where: { id: scene.manager.membershipId },
          data: { status: 'suspended' },
        }),
    );
    expect(answers.map((res) => res.status)).toEqual(answers.map(() => 404));
    expect(await eventCount()).toBe(before);
  });

  it('is refused when its sender lost their role', async () => {
    const [res] = await whileLocked(
      h,
      scene.org,
      'organization',
      scene.org.id,
      [changes(scene.manager)[5]!],
      (t) =>
        t.membership.update({
          where: { id: scene.manager.membershipId },
          data: { role: 'member' },
        }),
    );
    expect(res!.status).toBe(403);
  });

  it('is refused when its sender was taken out of the team that let them in', async () => {
    const team = await createTeamOf(h, scene.org, [scene.otherManager, scene.manager]);
    await giveTeam(h, scene.org, scene.project.id, team.id);
    const { membershipId } = scene.otherManager;
    const [res] = await whileLocked(
      h,
      scene.org,
      'organization',
      scene.org.id,
      [
        // Would keep them in the project without the team.
        () =>
          scene.otherManager.client.call(
            'post',
            `${scene.base}/projects/${scene.project.slug}/access`,
            { addMembers: [membershipId] },
          ),
      ],
      (t) => t.teamMember.deleteMany({ where: { teamId: team.id, membershipId } }),
    );
    expect(res!.status).toBe(404);
  });
});

it('writes the end of access through a deleted team into the history of each project', async () => {
  const { org, admin, project, otherMember } = scene;
  const team = await createTeamOf(h, org, [otherMember], 'Design');
  await giveTeam(h, org, project.id, team.id);
  await scene.setProject('archived');
  expect((await admin.client.call('delete', `${scene.base}/teams/${team.id}`)).status).toBe(204);
  expect(await eventsOf(h, org, project.id)).toMatchObject([
    {
      action: 'project.access_changed',
      actorId: admin.membershipId,
      changes: { teams: { from: 'Design', to: null, fromIds: [team.id] } },
    },
  ]);
});

it('hides suspended people of a project from its members (D17)', async () => {
  const { org, member, manager, colleague } = scene;
  await setMember(h, org, colleague, { status: 'suspended' });
  const seenBy = async (person: Person) =>
    (
      await person.client.call('get', `${scene.base}/projects/${scene.project.slug}`)
    ).body.members.some((row: { id: string }) => row.id === colleague.membershipId);
  expect([await seenBy(manager), await seenBy(member)]).toEqual([true, false]);
});
