import type { Role } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { can, type Permission } from '../../core/permissions';
import { createTeam as createPeople, setMember, withBrokenAudit } from '../organizations/testing';
import type { Person } from '../organizations/testing';
import { createTeamOf, eventsOf, giveTeam, refusal, whileLocked } from '../projects/testing';
import { teamRoutes } from './routes';

const h = createHarness();
let all: Awaited<ReturnType<typeof createPeople>>;
let outsider: Person; // a manager who is in no team
let team: { id: string };
beforeEach(async () => {
  all = await createPeople(h);
  outsider = await h.createPerson(all.org, 'manager');
  team = await createTeamOf(h, all.org, [all.manager, all.member], 'Platform');
});
afterAll(() => h.close());

const url = (path = '') => `/orgs/${all.org.slug}/teams${path}`;
const list = async (person: Person) => (await person.client.call('get', url())).body.teams;
const teamNow = async () =>
  (await list(all.admin)).find((row: { id: string }) => row.id === team.id);
const memberIds = async () =>
  ((await teamNow()).members as { id: string }[]).map((member) => member.id).sort();
const change = (by: Person, body: object, id = team.id) =>
  by.client.call('post', url(`/${id}/members`), body);
const rename = (by: Person, body: object = { name: 'Core', version: 1 }, id = team.id) =>
  by.client.call('patch', url(`/${id}`), body);
const remove = (by: Person, id = team.id) => by.client.call('delete', url(`/${id}`));
const activeMember = (person: Person) => ({
  id: person.membershipId,
  name: person.user.name,
  active: true,
});

const everyone: Role[] = ['admin', 'manager', 'member'];
const managers: Role[] = ['admin', 'manager'];
const actions = [
  { method: 'GET', path: '', ok: 200, allowed: everyone, outsider: 200 },
  { method: 'POST', path: '', body: { name: 'New' }, ok: 200, allowed: managers, outsider: 200 },
  {
    method: 'PATCH',
    path: '/:id',
    body: { name: 'New', version: 1 },
    ok: 200,
    allowed: managers,
    outsider: 403,
  },
  {
    method: 'POST',
    path: '/:id/members',
    body: { add: [], remove: [] },
    ok: 200,
    allowed: managers,
    outsider: 403,
  },
  { method: 'DELETE', path: '/:id', ok: 204, allowed: managers, outsider: 403 },
] as const;

it('covers every team route', () => expect(actions).toHaveLength(teamRoutes.length));

describe.each(actions)('$method /teams$path', (action) => {
  const { method, path, ok, allowed } = action;
  const body = 'body' in action ? action.body : undefined;
  const call = (person: Person, id = team.id) =>
    person.client.call(method, url(path.replace(':id', id)), body);

  // The service checks again, which would hide a wrong permission on the route.
  it('is declared for exactly these roles', () => {
    const { access } = teamRoutes.find(
      ({ endpoint }) => endpoint.method === method && endpoint.path === `/orgs/:org/teams${path}`,
    )!;
    const { organization } = access as { organization: Permission };
    expect(everyone.filter((role) => can(role, organization))).toEqual(allowed);
  });

  it.each(everyone)('as %s', async (role) => {
    expect((await call(all[role])).status).toBe(allowed.includes(role) ? ok : 403);
  });

  it('as a manager who is in no team', async () => {
    expect((await call(outsider)).status).toBe(action.outsider);
  });

  it('is 401 without a session and 404 from another organization', async () => {
    const path_ = url(path.replace(':id', team.id));
    expect((await h.newClient().call(method, path_, body)).status).toBe(401);
    const foreign = await h.createPerson(await h.createOrg(), 'admin');
    expect((await foreign.client.call(method, path_, body)).status).toBe(404);
  });

  it.runIf(path)("is 404 for another organization's team and an unknown one", async () => {
    const other = await createPeople(h);
    const theirs = await createTeamOf(h, other.org, [other.manager]);
    const answers = [await call(all.admin, theirs.id), await call(all.admin, crypto.randomUUID())];
    for (const res of answers) expect(refusal(res)).toEqual([404, 'NOT_FOUND']);
    // Nothing happened to it.
    const [kept] = (await other.admin.client.call('get', `/orgs/${other.org.slug}/teams`)).body
      .teams;
    expect(kept).toMatchObject({ id: theirs.id, name: 'Sample team', version: 1 });
  });
});

describe('teams list', () => {
  it('shows every team by name, with who is in it and never an email address', async () => {
    await createTeamOf(h, all.org, [], 'Alpha');
    await setMember(h, all.org, all.member, { status: 'suspended' });
    const res = await outsider.client.call('get', url());
    expect(res.body.teams.map((row: { name: string }) => row.name)).toEqual(['Alpha', 'Platform']);
    expect(res.body.teams[1].members).toHaveLength(2);
    expect(res.body.teams[1].members).toContainEqual({
      ...activeMember(all.member),
      active: false,
    });
    expect(JSON.stringify(res.body)).not.toContain('@');
  });
});

describe('creating a team', () => {
  it('adds the creator and the named people, and records it', async () => {
    const res = await outsider.client.call('post', url(), {
      name: 'Security',
      // Twice, and in capitals: still one person.
      memberIds: [all.member.membershipId, all.member.membershipId.toUpperCase()],
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Security', version: 1 });
    expect(res.body.members).toHaveLength(2);
    for (const person of [outsider, all.member])
      expect(res.body.members).toContainEqual(activeMember(person));
    const names = res.body.members.map((member: { name: string }) => member.name).join(', ');
    expect(await eventsOf(h, all.org, res.body.id)).toMatchObject([
      {
        action: 'team.created',
        recordType: 'team',
        actorId: outsider.membershipId,
        changes: { name: { from: null, to: 'Security' }, members: { from: null, to: names } },
      },
    ]);
  });

  it('is undone when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${all.org.id}'`, () =>
      all.admin.client.call('post', url(), { name: 'Ghost' }),
    );
    expect(res.status).toBe(500);
    expect(await list(all.admin)).toHaveLength(1);
  });
});

describe('ids in a request', () => {
  it('gives one answer for suspended people, unknown ids and other organizations', async () => {
    const suspended = await h.createPerson(all.org);
    await setMember(h, all.org, suspended, { status: 'suspended' });
    const blocked = await h.createPerson(all.org);
    await h.db.accounts.user.update({
      where: { id: blocked.user.id },
      data: { status: 'suspended' },
    });
    const foreign = await h.createPerson(await h.createOrg());
    const answers = [];
    for (const id of [
      suspended.membershipId,
      blocked.membershipId,
      foreign.membershipId,
      crypto.randomUUID(),
    ]) {
      const created = await all.admin.client.call('post', url(), { name: 'New', memberIds: [id] });
      const changed = await change(all.admin, { add: [id] });
      expect(Object.keys(created.body.error.fields)).toEqual(['memberIds']);
      expect(Object.keys(changed.body.error.fields)).toEqual(['add']);
      answers.push([created, changed].map(({ status, body }) => [status, body.error.message]));
    }
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);
    expect(answers[0]![0]![0]).toBe(400);
    expect(await list(all.admin)).toHaveLength(1);
  });

  it('refuses an unknown or foreign id to remove', async () => {
    const foreign = await h.createPerson(await h.createOrg());
    for (const id of [foreign.membershipId, crypto.randomUUID()]) {
      const res = await change(all.admin, { remove: [id] });
      expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['remove']]);
    }
  });
});

describe('two teams with one name', () => {
  it('are refused when one is made or renamed, in any capitals, but not across organizations', async () => {
    const make = (name: string) => all.admin.client.call('post', url(), { name });
    const taken = await make(' platform ');
    expect(refusal(taken)).toEqual([409, 'NAME_TAKEN']);
    expect(Object.keys(taken.body.error.fields)).toEqual(['name']);
    expect((await make('Plat_orm')).status, 'no wildcards').toBe(200);
    expect(refusal(await rename(all.admin, { name: 'PLAT_ORM', version: 1 }))).toEqual([
      409,
      'NAME_TAKEN',
    ]);
    expect((await rename(all.admin, { name: 'PLATFORM', version: 1 })).status).toBe(200);
    const elsewhere = await createPeople(h);
    const theirs = `/orgs/${elsewhere.org.slug}/teams`;
    expect((await elsewhere.admin.client.call('post', theirs, { name: 'Platform' })).status).toBe(
      200,
    );
  });

  it('are refused when both are made at once', async () => {
    const answers = await Promise.all(
      [1, 2].map(() => all.admin.client.call('post', url(), { name: 'Twins' })),
    );
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
  });
});

describe('renaming a team', () => {
  it('saves the name, raises the version and records both names', async () => {
    const res = await rename(all.manager);
    expect(res.body).toMatchObject({ name: 'Core', version: 2 });
    expect(await eventsOf(h, all.org, team.id)).toMatchObject([
      { action: 'team.renamed', changes: { name: { from: 'Platform', to: 'Core' } } },
    ]);
  });

  it('refuses an old version and changes nothing for the same name', async () => {
    expect((await rename(all.manager, { name: 'Platform', version: 1 })).body.version).toBe(1);
    expect(await eventsOf(h, all.org, team.id)).toEqual([]);
    await rename(all.manager);
    expect(refusal(await rename(all.manager, { name: 'Other', version: 1 }))).toEqual([
      409,
      'CHANGED_MEANWHILE',
    ]);
    expect((await teamNow()).name).toBe('Core');
  });

  it('lets one of two parallel changes through', async () => {
    const answers = await whileLocked(h, all.org, 'team', team.id, [
      () => rename(all.admin, { name: 'One', version: 1 }),
      () => rename(all.manager, { name: 'Two', version: 1 }),
    ]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await eventsOf(h, all.org, team.id)).toHaveLength(1);
  });
});

describe('changing who is in a team', () => {
  it('adds and removes, raises the version and records the names', async () => {
    const res = await change(all.manager, {
      add: [outsider.membershipId],
      remove: [all.member.membershipId],
    });
    expect(res.body.version).toBe(2);
    expect(await memberIds()).toEqual([all.manager.membershipId, outsider.membershipId].sort());
    expect(await eventsOf(h, all.org, team.id)).toMatchObject([
      {
        action: 'team.members_changed',
        changes: { members: { from: all.member.user.name, to: outsider.user.name } },
      },
    ]);
  });

  it('writes nothing when nothing changes', async () => {
    const res = await change(all.manager, {
      add: [all.member.membershipId],
      remove: [outsider.membershipId],
    });
    expect([res.status, res.body.version]).toEqual([200, 1]);
    expect(await eventsOf(h, all.org, team.id)).toEqual([]);
  });

  it('can take out someone who is suspended', async () => {
    await setMember(h, all.org, all.member, { status: 'suspended' });
    const res = await change(all.manager, { remove: [all.member.membershipId] });
    expect(res.body.members).toEqual([activeMember(all.manager)]);
  });

  it('refuses the same person in both lists, however the id is written', async () => {
    const res = await change(all.admin, {
      add: [outsider.membershipId],
      remove: [outsider.membershipId.toUpperCase()],
    });
    expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['remove']]);
  });

  it('adds someone once when two requests do it together', async () => {
    const add = { add: [outsider.membershipId] };
    const answers = await whileLocked(h, all.org, 'team', team.id, [
      () => change(all.admin, add),
      () => change(all.manager, add),
    ]);
    expect(answers.map((res) => res.status)).toEqual([200, 200]);
    expect(await eventsOf(h, all.org, team.id)).toHaveLength(1);
  });
});

describe('a manager outside a team', () => {
  it('cannot let themself in, and sees no more projects than before', async () => {
    const project = await h.createProject(all.org, all.manager);
    await giveTeam(h, all.org, project.id, team.id);
    const own = outsider.membershipId;
    for (const body of [
      { add: [own] },
      { add: [own.toUpperCase()] },
      { add: [own], remove: [all.manager.membershipId] },
    ])
      expect((await change(outsider, body)).status).toBe(403);
    expect(await memberIds()).not.toContain(own);
    const path = `/orgs/${all.org.slug}/projects/${project.slug}`;
    expect((await outsider.client.call('get', path)).status).toBe(404);
  });

  const leave =
    (person: Person) => (t: Parameters<Parameters<typeof h.db.forOrganization>[1]>[0]) =>
      t.teamMember.deleteMany({ where: { teamId: team.id, membershipId: person.membershipId } });

  it('cannot use a request that was sent before they were taken out', async () => {
    const accomplice = outsider.membershipId;
    const answers = await whileLocked(
      h,
      all.org,
      'team',
      team.id,
      [
        () => change(all.manager, { add: [all.manager.membershipId, accomplice] }),
        () => rename(all.manager),
        () => remove(all.manager),
      ],
      leave(all.manager),
    );
    expect(answers.map((res) => res.status)).toEqual([403, 403, 403]);
    expect(await memberIds()).toEqual([all.member.membershipId]);
  });

  it('loses the right when their role changes while they wait', async () => {
    const [demoted] = await whileLocked(
      h,
      all.org,
      'team',
      team.id,
      [() => rename(all.manager)],
      (t) =>
        t.membership.update({
          where: { id: all.manager.membershipId },
          data: { role: 'member' },
        }),
    );
    expect(demoted!.status).toBe(403);
    const [suspended] = await whileLocked(
      h,
      all.org,
      'team',
      team.id,
      [() => rename(all.admin)],
      (t) =>
        t.membership.update({
          where: { id: all.admin.membershipId },
          data: { status: 'suspended' },
        }),
    );
    expect(suspended!.status).toBe(404);
  });
});

describe('deleting a team', () => {
  it('ends the access it gave, and records what it was', async () => {
    const project = await h.createProject(all.org, outsider);
    await giveTeam(h, all.org, project.id, team.id);
    const see = async () =>
      (await all.member.client.call('get', `/orgs/${all.org.slug}/projects/${project.slug}`))
        .status;
    expect(await see()).toBe(200);
    expect((await remove(all.manager)).status).toBe(204);
    expect(await see()).toBe(404);
    expect(await teamNow()).toBeUndefined();
    const [event] = await eventsOf(h, all.org, team.id);
    expect(event).toMatchObject({
      action: 'team.deleted',
      changes: {
        name: { from: 'Platform', to: null },
        members: { from: expect.stringContaining(all.member.user.name), to: null },
        projects: { from: project.name, to: null },
      },
    });
  });

  it('happens once when two people do it together', async () => {
    const answers = await whileLocked(h, all.org, 'team', team.id, [
      () => remove(all.admin),
      () => remove(all.manager),
    ]);
    expect(answers.map((res) => res.status).sort()).toEqual([204, 404]);
    expect(await eventsOf(h, all.org, team.id)).toHaveLength(1);
  });
});

it('hides suspended people from members, but not from managers', async () => {
  await setMember(h, all.org, all.member, { status: 'active' });
  const gone = await h.createPerson(all.org, 'member');
  await change(all.admin, { add: [gone.membershipId] });
  await setMember(h, all.org, gone, { status: 'suspended' });
  const seenBy = async (person: Person) =>
    ((await list(person)) as { id: string; members: { id: string }[] }[])
      .find((row) => row.id === team.id)!
      .members.some((member) => member.id === gone.membershipId);
  expect([await seenBy(all.manager), await seenBy(all.member)]).toEqual([true, false]);
});
