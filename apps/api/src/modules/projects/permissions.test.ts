import type { Role } from '@sentineldesk/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, type Org } from '../../../test/harness';
import { can, type Permission } from '../../core/permissions';
import { createTeam as createPeople, type Person } from '../organizations/testing';
import { projectRoutes } from './routes';
import { createTeamOf, eventsOf, giveTeam, refusal } from './testing';

/** docs/permissions.md for projects: who is refused, and what stays hidden. */
const h = createHarness();
let all: Awaited<ReturnType<typeof createPeople>>;
let hidden: Record<'manager' | 'member', Person>; // in the organization, not in the project
let project: { id: string; slug: string };
beforeEach(async () => {
  all = await createPeople(h);
  hidden = {
    manager: await h.createPerson(all.org, 'manager'),
    member: await h.createPerson(all.org, 'member'),
  };
  project = await h.createProject(all.org, all.manager, [all.member]);
});
afterAll(() => h.close());

const everyone: Role[] = ['admin', 'manager', 'member'];
const managers: Role[] = ['admin', 'manager'];
const actions = [
  { method: 'GET', path: '/:project', body: undefined, allowed: everyone },
  { method: 'PATCH', path: '/:project', body: { name: 'New', version: 1 }, allowed: managers },
  { method: 'POST', path: '/:project/access', body: {}, allowed: managers },
  {
    method: 'POST',
    path: '/:project/status',
    body: { status: 'completed', version: 1 },
    allowed: managers,
  },
] as const;

const at = (org: Org, path: string, slug = project.slug) =>
  `/orgs/${org.slug}/projects${path.replace(':project', slug)}`;

it('covers every project route', () => expect(actions).toHaveLength(projectRoutes.length - 2));

describe.each(actions)('$method /projects$path', ({ method, path, body, allowed }) => {
  const call = (person: Person, slug = project.slug) =>
    person.client.call(method, at(all.org, path, slug), body);

  it.each(everyone)('as %s of the project', async (role) => {
    const res = await call(all[role]);
    expect(res.status).toBe(allowed.includes(role) ? 200 : 403);
  });

  it('works for someone who is in it through a team', async () => {
    const team = await createTeamOf(h, all.org, [hidden.manager, hidden.member]);
    await giveTeam(h, all.org, project.id, team.id);
    expect((await call(hidden.member)).status).toBe(allowed.includes('member') ? 200 : 403);
    expect((await call(hidden.manager)).status).toBe(200);
  });

  it('is 404 for people outside the project, the same as for one that does not exist', async () => {
    for (const person of [hidden.manager, hidden.member, all.admin, all.manager, all.member]) {
      const missing = await call(person, 'no-such-project');
      expect(refusal(missing)).toEqual([404, 'NOT_FOUND']);
      if (person !== hidden.manager && person !== hidden.member) continue;
      const res = await call(person);
      expect({ ...res.body.error, requestId: 0 }).toEqual({ ...missing.body.error, requestId: 0 });
    }
    expect(await eventsOf(h, all.org, project.id)).toEqual([]);
  });

  it('is 401 without a session and 404 from and into another organization', async () => {
    const url = at(all.org, path);
    expect((await h.newClient().call(method, url, body)).status).toBe(401);
    const other = await createPeople(h);
    expect((await other.admin.client.call(method, url, body)).status).toBe(404);
    expect((await other.admin.client.call(method, at(other.org, path), body)).status).toBe(404);
    expect(await eventsOf(h, all.org, project.id)).toEqual([]);
  });

  it('says 404 and 403 before 409', async () => {
    await h.db.forOrganization(all.org.id, (t) =>
      t.project.update({ where: { id: project.id }, data: { status: 'archived', version: 9 } }),
    );
    if (method === 'GET') return;
    expect((await call(hidden.manager)).status).toBe(404);
    expect((await call(all.member)).status).toBe(403);
    expect((await call(all.manager)).status).toBe(409);
  });
});

describe('GET and POST /projects', () => {
  const list = (person: Person) => person.client.call('get', `/orgs/${all.org.slug}/projects`);
  const create = (person: Person) =>
    person.client.call('post', `/orgs/${all.org.slug}/projects`, {
      name: 'Alpha',
      leadId: all.manager.membershipId,
    });

  it('declares who may create', () => {
    const { access } = projectRoutes.find(({ endpoint }) => endpoint.method === 'POST')!;
    const { organization } = access as { organization: Permission };
    expect(everyone.filter((role) => can(role, organization))).toEqual(managers);
  });

  it.each(everyone)('creating as %s', async (role) => {
    expect((await create(all[role])).status).toBe(managers.includes(role) ? 200 : 403);
  });

  it('lists only the projects someone can see', async () => {
    const seen = async (person: Person) =>
      (await list(person)).body.projects.map((row: { id: string }) => row.id);
    for (const role of everyone) expect(await seen(all[role])).toEqual([project.id]);
    expect(await seen(hidden.manager)).toEqual([]);
    expect(await seen(hidden.member)).toEqual([]);
    const team = await createTeamOf(h, all.org, [hidden.member]);
    await giveTeam(h, all.org, project.id, team.id);
    expect(await seen(hidden.member)).toEqual([project.id]);
  });

  it('is 401 without a session and 404 from another organization', async () => {
    const foreign = await h.createPerson(await h.createOrg(), 'admin');
    const visitor = { ...foreign, client: h.newClient() };
    for (const call of [list, create]) {
      expect((await call(visitor)).status).toBe(401);
      expect((await call(foreign)).status).toBe(404);
    }
  });
});
