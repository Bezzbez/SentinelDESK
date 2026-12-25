import type { ProjectStatus } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import {
  allAtOnce,
  createTeam as createPeople,
  type Person,
  setMember,
  withBrokenAudit,
} from '../organizations/testing';
import { createTeamOf, eventsOf, giveTeam, refusal, replaced, whileLocked } from './testing';

const h = createHarness();
let all: Awaited<ReturnType<typeof createPeople>>;
let other: Person; // a manager outside the project
let project: Awaited<ReturnType<typeof h.createProject>>;
beforeEach(async () => {
  all = await createPeople(h);
  other = await h.createPerson(all.org, 'manager');
  project = await h.createProject(all.org, all.manager, [all.member]);
});
afterAll(() => h.close());

const projects = () => `/orgs/${all.org.slug}/projects`;
const url = (path = '') => `${projects()}/${project.slug}${path}`;
const get = (person: Person) => person.client.call('get', url());
const create = (person: Person, body: object = {}) =>
  person.client.call('post', projects(), {
    name: 'Alpha',
    leadId: all.manager.membershipId,
    ...body,
  });
const update = (person: Person, body: object, version = 1) =>
  person.client.call('patch', url(), { version, ...body });
const access = (person: Person, body: object) => person.client.call('post', url('/access'), body);
const move = (person: Person, status: ProjectStatus, version = 1) =>
  person.client.call('post', url('/status'), { status, version });
const inOrg = <T>(run: Parameters<typeof h.db.forOrganization<T>>[1]) =>
  h.db.forOrganization(all.org.id, run);
const events = () => eventsOf(h, all.org, project.id);
const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();
const idsOf = (...people: Person[]) => people.map((person) => person.membershipId).sort();
const fieldsOf = (res: { status: number; body: { error: { fields: object } } }) => [
  res.status,
  Object.keys(res.body.error.fields),
];
const shown = (person: Person) => ({
  id: person.membershipId,
  name: person.user.name,
  active: true,
});

describe('creating a project', () => {
  it('adds the creator, the lead, people and teams, and records it all', async () => {
    const team = await createTeamOf(h, all.org, [other], 'Security');
    const res = await create(all.admin, {
      name: 'Tenant Isolation',
      summary: 'Keep them apart',
      endsOn: '2027-03-01',
      memberIds: idsOf(all.member, all.manager),
      teamIds: [team.id],
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      slug: expect.stringMatching(/^tenant-isolation-[a-z0-9]{4}$/),
      name: 'Tenant Isolation',
      summary: 'Keep them apart',
      endsOn: '2027-03-01',
      status: 'active',
      lead: shown(all.manager),
      teams: [{ id: team.id, name: 'Security' }],
      tasks: { total: 0, done: 0, late: 0 },
      health: null,
      findings: { open: 0, critical: 0, conflicts: 0 },
      version: 1,
    });
    expect(ids(res.body.members)).toEqual(idsOf(all.admin, all.manager, all.member));
    expect(ids(res.body.people)).toEqual(idsOf(all.admin, all.manager, all.member, other));
    expect(JSON.stringify(res.body)).not.toContain('@');
    const names = res.body.members.map((member: { name: string }) => member.name).join(', ');
    const [event, ...rest] = await eventsOf(h, all.org, res.body.id);
    expect(rest).toEqual([]);
    expect(event).toMatchObject({
      action: 'project.created',
      recordType: 'project',
      actorId: all.admin.membershipId,
      actorName: all.admin.user.name,
    });
    expect(event!.changes).toEqual({
      name: { from: null, to: 'Tenant Isolation' },
      summary: { from: null, to: 'Keep them apart' },
      lead: replaced([], [all.manager]),
      endsOn: { from: null, to: '2027-03-01' },
      members: { from: null, to: names, fromIds: [], toIds: expect.any(Array) },
      teams: replaced([], [team]),
    });
  });

  it('refuses people and teams that cannot be used, always in the same words', async () => {
    const gone = await h.createPerson(all.org);
    await setMember(h, all.org, gone, { status: 'suspended' });
    const foreign = await createPeople(h);
    const theirTeam = await createTeamOf(h, foreign.org, [foreign.manager]);
    const people = [gone.membershipId, foreign.member.membershipId, crypto.randomUUID()];
    const cases = [
      ['leadId', people, (id: string) => ({ leadId: id })],
      ['memberIds', people, (id: string) => ({ memberIds: [all.member.membershipId, id] })],
      ['teamIds', [theirTeam.id, crypto.randomUUID()], (id: string) => ({ teamIds: [id] })],
    ] as const;
    for (const [field, wrong, body] of cases) {
      const answers = await Promise.all(wrong.map((id) => create(all.admin, body(id))));
      for (const res of answers) expect(fieldsOf(res)).toEqual([400, [field]]);
      expect(new Set(answers.map((res) => res.body.error.fields[field])).size).toBe(1);
    }
    expect(await inOrg((t) => t.project.count())).toBe(1);
  });

  it('gives every one of many parallel projects its own address', async () => {
    const answers = await allAtOnce(
      h,
      all.org,
      Array.from({ length: 6 }, () => () => create(all.admin, { name: 'New' })),
    );
    expect(answers.map((res) => res.status)).toEqual(Array(6).fill(200));
    const slugs = answers.map((res) => res.body.slug as string);
    expect(new Set(slugs).size).toBe(6);
    for (const slug of slugs) expect(slug).toMatch(/^new-[a-z0-9]{4}$/);
  });

  it('gets an address that never tells whether a hidden project has the same name', async () => {
    const free = await create(other, { leadId: other.membershipId });
    const hidden = await create(all.manager, { name: 'Beta' });
    expect((await other.client.call('get', `${projects()}/${hidden.body.slug}`)).status).toBe(404);
    const taken = await create(other, { name: 'Beta', leadId: other.membershipId });
    expect([free.status, taken.status]).toEqual([200, 200]);
    expect(free.body.slug).toMatch(/^alpha-[a-z0-9]{4}$/);
    expect(taken.body.slug).toMatch(/^beta-[a-z0-9]{4}$/);
  });
});

describe('reading a project', () => {
  it('lists everyone who can own a task: admins, members and people in its teams', async () => {
    const teammate = await h.createPerson(all.org);
    const gone = await h.createPerson(all.org);
    const team = await createTeamOf(h, all.org, [teammate, gone]);
    await giveTeam(h, all.org, project.id, team.id);
    await setMember(h, all.org, gone, { status: 'suspended' });
    await setMember(h, all.org, all.member, { status: 'suspended' });
    const { body } = await get(all.manager);
    expect(ids(body.people)).toEqual(idsOf(all.admin, all.manager, teammate));
    // Someone suspended stays a member, and is marked.
    expect(ids(body.members)).toEqual(idsOf(all.manager, all.member));
    expect(body.members).toContainEqual({ ...shown(all.member), active: false });
    expect(JSON.stringify(body)).not.toContain('@');
  });
});

describe('changing details', () => {
  it('saves them, keeps the address, raises the version and records old and new', async () => {
    const res = await update(all.manager, {
      name: 'Renamed',
      summary: 'Why',
      endsOn: '2027-01-31',
      leadId: other.membershipId,
    });
    expect(res.body).toMatchObject({
      name: 'Renamed',
      slug: project.slug,
      summary: 'Why',
      endsOn: '2027-01-31',
      lead: shown(other),
      version: 2,
    });
    expect(ids(res.body.members)).toEqual(idsOf(all.manager, all.member, other));
    const [event] = await events();
    expect(event).toMatchObject({ action: 'project.updated', actorId: all.manager.membershipId });
    expect(event!.changes).toEqual({
      name: { from: project.name, to: 'Renamed' },
      summary: { from: '', to: 'Why' },
      endsOn: { from: null, to: '2027-01-31' },
      lead: replaced([all.manager], [other]),
      members: replaced([], [other]),
    });
    const cleared = await update(all.manager, { endsOn: null }, 2);
    expect(cleared.body).toMatchObject({ endsOn: null, name: 'Renamed', version: 3 });
  });

  it.each(['0001-01-01', '9999-12-31'])('saves the date %s', async (endsOn) => {
    expect((await update(all.manager, { endsOn })).body.endsOn).toBe(endsOn);
  });

  it('opens the project to a new lead who could not see it, for good', async () => {
    const outsider = await h.createPerson(all.org);
    const teammate = await h.createPerson(all.org);
    const team = await createTeamOf(h, all.org, [teammate]);
    await giveTeam(h, all.org, project.id, team.id);
    expect((await get(outsider)).status).toBe(404);
    expect((await update(all.manager, { leadId: outsider.membershipId })).status).toBe(200);
    expect((await get(outsider)).body.lead).toEqual(shown(outsider));

    // Someone who sees it only through a team is added too, or they could lose it with the team.
    expect((await update(all.manager, { leadId: teammate.membershipId }, 2)).status).toBe(200);
    await access(all.manager, { removeTeams: [team.id] });
    expect((await get(teammate)).status).toBe(200);
    expect((await events()).slice(0, 2).map(({ changes }) => changes)).toEqual([
      { lead: replaced([all.manager], [outsider]), members: replaced([], [outsider]) },
      { lead: replaced([outsider], [teammate]), members: replaced([], [teammate]) },
    ]);
  });

  it('does not make someone the lead who is suspended at that moment', async () => {
    const [res] = await allAtOnce(
      h,
      all.org,
      [() => update(all.manager, { leadId: other.membershipId })],
      (t) =>
        t.membership.update({ where: { id: other.membershipId }, data: { status: 'suspended' } }),
    );
    expect(fieldsOf(res!)).toEqual([400, ['leadId']]);
    expect(ids((await get(all.admin)).body.members)).toEqual(idsOf(all.manager, all.member));
  });

  it('does not add a new lead twice', async () => {
    const res = await update(all.manager, { leadId: all.member.membershipId });
    expect(ids(res.body.members)).toEqual(idsOf(all.manager, all.member));
    expect((await events())[0]!.changes).toEqual({
      lead: replaced([all.manager], [all.member]),
    });
  });

  it('writes nothing when nothing changes, also with a suspended lead', async () => {
    await setMember(h, all.org, all.manager, { status: 'suspended' });
    const res = await update(all.admin, {
      name: project.name,
      summary: '',
      endsOn: null,
      leadId: all.manager.membershipId.toUpperCase(),
    });
    expect([res.status, res.body.version, res.body.lead.active]).toEqual([200, 1, false]);
    expect(await events()).toEqual([]);
  });

  it('refuses a lead who cannot be used, and an old version', async () => {
    const foreign = await h.createPerson(await h.createOrg());
    for (const leadId of [foreign.membershipId, crypto.randomUUID()])
      expect(fieldsOf(await update(all.manager, { leadId }))).toEqual([400, ['leadId']]);
    await update(all.manager, { name: 'First' });
    expect(refusal(await update(all.admin, { name: 'Second' }))).toEqual([
      409,
      'CHANGED_MEANWHILE',
    ]);
    expect((await get(all.manager)).body.name).toBe('First');
  });

  it('lets one of two parallel changes through', async () => {
    const answers = await whileLocked(h, all.org, 'project', project.id, [
      () => update(all.admin, { name: 'One' }),
      () => update(all.manager, { name: 'Two' }),
    ]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await events()).toHaveLength(1);
  });

  it('is undone when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${all.org.id}'`, () =>
      update(all.manager, { name: 'Ghost', leadId: other.membershipId }),
    );
    expect(res.status).toBe(500);
    const { body } = await get(all.manager);
    expect(body).toMatchObject({ name: project.name, version: 1, lead: shown(all.manager) });
    expect(ids(body.members)).toEqual(idsOf(all.manager, all.member));
  });
});

describe('changing access', () => {
  it('adds and removes people and teams, raises the version and records names', async () => {
    const [old, added] = [
      await createTeamOf(h, all.org, [], 'Old team'),
      await createTeamOf(h, all.org, [], 'New team'),
    ];
    await giveTeam(h, all.org, project.id, old.id);
    const res = await access(all.manager, {
      addMembers: idsOf(other),
      removeMembers: idsOf(all.member),
      addTeams: [added.id],
      removeTeams: [old.id],
    });
    expect(res.body.version).toBe(2);
    expect(ids(res.body.members)).toEqual(idsOf(all.manager, other));
    expect(res.body.teams).toEqual([{ id: added.id, name: 'New team' }]);
    const [event] = await events();
    expect(event!.action).toBe('project.access_changed');
    expect(event!.changes).toEqual({
      members: replaced([all.member], [other]),
      teams: replaced([old], [added]),
    });
    expect((await get(all.member)).status).toBe(404);
  });

  it('writes nothing when nothing changes', async () => {
    const res = await access(all.manager, {
      addMembers: idsOf(all.member),
      removeMembers: idsOf(other),
    });
    expect([res.status, res.body.version]).toEqual([200, 1]);
    expect(await events()).toEqual([]);
  });

  it('refuses ids that cannot be used, and one in both lists', async () => {
    const gone = await h.createPerson(all.org);
    await setMember(h, all.org, gone, { status: 'suspended' });
    const foreign = await createPeople(h);
    const theirs = await createTeamOf(h, foreign.org, []);
    const ours = await createTeamOf(h, all.org, []);
    const cases: [string, object][] = [
      ['addMembers', { addMembers: idsOf(gone) }],
      ['addMembers', { addMembers: idsOf(foreign.member) }],
      ['removeMembers', { removeMembers: idsOf(foreign.member) }],
      ['addTeams', { addTeams: [theirs.id] }],
      ['removeTeams', { removeTeams: [theirs.id] }],
      ['removeMembers', { addMembers: idsOf(other), removeMembers: idsOf(other) }],
      ['removeTeams', { addTeams: [ours.id], removeTeams: [ours.id.toUpperCase()] }],
    ];
    for (const [field, body] of cases)
      expect(fieldsOf(await access(all.manager, body)), JSON.stringify(body)).toEqual([
        400,
        [field],
      ]);
    expect(await events()).toEqual([]);
  });

  it('keeps the lead, however the id is written', async () => {
    for (const id of [all.manager.membershipId, all.manager.membershipId.toUpperCase()]) {
      const res = await access(all.admin, { removeMembers: [id, all.member.membershipId] });
      expect(refusal(res)).toEqual([409, 'LEAD_STAYS']);
      expect(res.body.error.message).toContain('Choose another lead first');
    }
    expect(ids((await get(all.admin)).body.members)).toEqual(idsOf(all.manager, all.member));
  });

  it('never leaves a lead outside when someone becomes lead and is removed together', async () => {
    const answers = await whileLocked(h, all.org, 'project', project.id, [
      () => update(all.admin, { leadId: all.member.membershipId }),
      () => access(all.manager, { removeMembers: idsOf(all.member) }),
    ]);
    const { body } = await get(all.admin);
    expect(ids(body.members)).toContain(body.lead.id);
    expect(answers.map((res) => res.status)).toContain(409);
  });

  it('lets a manager leave: it is saved, and the project is hidden from then on', async () => {
    await access(all.admin, { addMembers: idsOf(other) });
    const before = (await get(other)).body;
    const res = await access(other, { removeMembers: idsOf(other) });
    expect(res.status).toBe(200);
    // Nothing they could not see a moment before.
    expect(res.body).toEqual({
      ...before,
      version: 3,
      members: before.members.filter((row: { id: string }) => row.id !== other.membershipId),
      people: before.people.filter((row: { id: string }) => row.id !== other.membershipId),
    });
    for (const again of [
      await get(other),
      await access(other, { addMembers: idsOf(other) }),
      await update(other, { name: 'Back' }, 3),
    ])
      expect(again.status).toBe(404);
    expect((await events()).at(-1)!.changes).toEqual({
      members: replaced([other], []),
    });
  });

  it('refuses a request that waited while its sender was removed', async () => {
    const answers = await whileLocked(
      h,
      all.org,
      'project',
      project.id,
      [
        () => access(all.manager, { addMembers: idsOf(other) }),
        () => move(all.manager, 'completed'),
      ],
      (t) =>
        t.projectMember.deleteMany({
          where: { projectId: project.id, membershipId: all.manager.membershipId },
        }),
    );
    expect(answers.map((res) => res.status)).toEqual([404, 404]);
  });

  it('answers 400 when the team is deleted while it is being added', async () => {
    const team = await createTeamOf(h, all.org, []);
    const [added, created] = await whileLocked(
      h,
      all.org,
      'team',
      team.id,
      [
        () => access(all.manager, { addTeams: [team.id] }),
        () => create(all.manager, { teamIds: [team.id] }),
      ],
      (t) => t.team.delete({ where: { id: team.id } }),
    );
    expect(fieldsOf(added!)).toEqual([400, ['addTeams']]);
    expect(fieldsOf(created!)).toEqual([400, ['teamIds']]);
  });

  it('changes details, people and a team side by side without an error', async () => {
    const team = await createTeamOf(h, all.org, [all.manager]);
    const answers = await Promise.all([
      access(all.admin, { addTeams: [team.id], removeMembers: idsOf(all.member) }),
      access(all.manager, { addMembers: idsOf(other) }),
      all.admin.client.call('delete', `/orgs/${all.org.slug}/teams/${team.id}`),
      all.admin.client.call('post', `/orgs/${all.org.slug}/members/${other.membershipId}/suspend`),
      all.admin.client.call('get', projects()),
    ]);
    for (const res of answers) expect(res.status).toBeLessThan(500);
  });
});

describe('changing the status', () => {
  const steps: Record<ProjectStatus, ProjectStatus[]> = {
    active: ['completed'],
    completed: ['archived', 'active'],
    archived: ['active'],
  };
  const all3 = Object.keys(steps) as ProjectStatus[];
  const set = (status: ProjectStatus) =>
    inOrg((t) => t.project.update({ where: { id: project.id }, data: { status } }));

  it.each(all3.flatMap((from) => all3.map((to) => [from, to] as const)))(
    '%s to %s',
    async (from, to) => {
      await set(from);
      const res = await move(all.manager, to);
      if (steps[from].includes(to)) {
        expect(res.body).toMatchObject({ status: to, version: 2 });
        expect(await events()).toMatchObject([
          { action: 'project.status_changed', changes: { status: { from, to } } },
        ]);
      } else {
        expect(refusal(res)).toEqual([409, 'WRONG_STATUS_STEP']);
        expect(await events()).toEqual([]);
      }
    },
  );

  it('completes a project that has unfinished tasks', async () => {
    await h.createTask(all.org, project, all.member);
    expect((await move(all.manager, 'completed')).body.tasks).toMatchObject({ total: 1, done: 0 });
  });

  it('refuses an old version, and one of two parallel steps', async () => {
    expect(refusal(await move(all.manager, 'completed', 2))).toEqual([409, 'CHANGED_MEANWHILE']);
    const answers = await whileLocked(h, all.org, 'project', project.id, [
      () => move(all.admin, 'completed'),
      () => move(all.manager, 'completed'),
    ]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await events()).toHaveLength(1);
  });

  it.each(['completed', 'archived'] as const)('allows no other change when %s', async (status) => {
    await set(status);
    for (const res of [
      await update(all.manager, { name: 'Late change' }),
      await access(all.manager, { addMembers: idsOf(other) }),
    ])
      expect(refusal(res)).toEqual([409, 'PROJECT_NOT_ACTIVE']);
    expect(await events()).toEqual([]);
  });

  it('stops a change that waited while the project was completed', async () => {
    const [res] = await whileLocked(
      h,
      all.org,
      'project',
      project.id,
      [() => access(all.manager, { addMembers: idsOf(other) })],
      (t) => t.project.update({ where: { id: project.id }, data: { status: 'completed' } }),
    );
    expect(refusal(res!)).toEqual([409, 'PROJECT_NOT_ACTIVE']);
  });
});
