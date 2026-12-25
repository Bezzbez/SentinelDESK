import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { createTeamOf, giveTeam } from '../projects/testing';
import { taskRoutes } from './routes';
import { createScene, type Scene } from './testing';

/** docs/permissions.md for tasks and comments. The member owns the task and wrote the comment. */
const inside = ['admin', 'manager', 'member', 'colleague'] as const;
type Insider = (typeof inside)[number];
const managers: Insider[] = ['admin', 'manager'];

const actions: {
  name: string;
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  body?: (scene: Scene) => object;
  allowed: readonly Insider[];
  ok?: number;
}[] = [
  { name: 'list tasks', method: 'get', path: '/tasks', allowed: inside },
  { name: 'download tasks', method: 'post', path: '/tasks/export', allowed: inside },
  {
    name: 'create a task',
    method: 'post',
    path: '/projects/:project/tasks',
    body: (scene) => ({
      title: 'New',
      ownerId: scene.member.membershipId,
      startsOn: '2026-01-01',
      endsOn: '2026-01-02',
    }),
    allowed: managers,
  },
  { name: 'read a task', method: 'get', path: '/tasks/:task', allowed: inside },
  {
    name: 'edit a task',
    method: 'patch',
    path: '/tasks/:task',
    body: () => ({ title: 'Changed', version: 1 }),
    allowed: managers,
  },
  {
    name: 'change a status',
    method: 'post',
    path: '/tasks/:task/status',
    body: () => ({ status: 'in_progress', version: 1 }),
    allowed: ['admin', 'manager', 'member'],
  },
  { name: 'read the history', method: 'get', path: '/tasks/:task/history', allowed: inside },
  { name: 'read comments', method: 'get', path: '/tasks/:task/comments', allowed: inside },
  {
    name: 'comment',
    method: 'post',
    path: '/tasks/:task/comments',
    body: () => ({ body: 'Hello' }),
    allowed: inside,
  },
  {
    name: 'edit a comment',
    method: 'patch',
    path: '/comments/:comment',
    body: () => ({ body: 'Hello again', version: 1 }),
    allowed: ['member'],
  },
  {
    name: 'delete a comment',
    method: 'delete',
    path: '/comments/:comment',
    allowed: ['member'],
    ok: 204,
  },
];

it('covers every route of this module', () => {
  const pattern = (path: string) => `/orgs/:org${path.replace(/:task|:comment/, ':id')}`;
  expect(actions.map((a) => `${a.method.toUpperCase()} ${pattern(a.path)}`).sort()).toEqual(
    taskRoutes.map(({ endpoint }) => `${endpoint.method} ${endpoint.path}`).sort(),
  );
});

const h = createHarness();
let scene: Scene;
let foreign: Scene;
const commentIn = ({ inOrg, org, task, member }: Scene) =>
  inOrg((t) =>
    t.comment.create({
      data: {
        organizationId: org.id,
        taskId: task.id,
        authorId: member.membershipId,
        body: 'First',
      },
    }),
  );
const pathIn = async (path: string, records: Scene) =>
  path
    .replace(':project', records.project.slug)
    .replace(':task', records.task.id)
    .replace(':comment', (await commentIn(records)).id);

beforeAll(async () => {
  foreign = await createScene(h);
});
beforeEach(async () => {
  scene = await createScene(h);
});
afterAll(() => h.close());

describe.each(actions)('$name', ({ method, path, body, allowed, ok = 200 }) => {
  it.each(inside)('as %s', async (who) => {
    const url = scene.base + (await pathIn(path, scene));
    const res = await scene[who].client.call(method, url, body?.(scene));
    expect(res.status).toBe(allowed.includes(who) ? ok : 403);
    if (res.status === 403) expect(res.body.error.code).toBe('NOT_ALLOWED');
  });

  it('is 401 without a session', async () => {
    const url = scene.base + (await pathIn(path, scene));
    expect((await h.newClient().call(method, url, body?.(scene))).status).toBe(401);
  });

  it('is 404 for an admin of another organization', async () => {
    const url = scene.base + (await pathIn(path, scene));
    expect((await foreign.admin.client.call(method, url, body?.(scene))).status).toBe(404);
  });
});

describe.each(actions.filter(({ path }) => path.includes(':')))(
  '$name',
  ({ method, path, body }) => {
    it.each(['otherManager', 'otherMember'] as const)(
      'is 404 for the %s outside the project, whatever its state',
      async (who) => {
        const url = scene.base + (await pathIn(path, scene));
        for (const status of ['active', 'archived'] as const) {
          await scene.setProject(status);
          const res = await scene[who].client.call(method, url, body?.(scene));
          expect([res.status, res.body.error.code]).toEqual([404, 'NOT_FOUND']);
        }
      },
    );

    it("is 404 for another organization's record and an unknown one", async () => {
      const unknown = path
        .replace(':project', 'no-such-project')
        .replace(/:task|:comment/, crypto.randomUUID());
      for (const wrong of [await pathIn(path, foreign), unknown]) {
        const res = await scene.admin.client.call(method, scene.base + wrong, body?.(scene));
        expect(res.status).toBe(404);
      }
    });
  },
);

const changes = actions.filter(({ method, path }) => method !== 'get' && path.includes(':'));
describe.each(changes)(
  '$name in a project that is not active',
  ({ method, path, body, allowed }) => {
    it.each(['completed', 'archived'] as const)('is refused when %s', async (status) => {
      const url = scene.base + (await pathIn(path, scene));
      await scene.setProject(status);
      for (const who of inside) {
        const res = await scene[who].client.call(method, url, body?.(scene));
        expect([who, res.status, res.body.error.code]).toEqual(
          allowed.includes(who) ? [who, 409, 'PROJECT_NOT_ACTIVE'] : [who, 403, 'NOT_ALLOWED'],
        );
      }
      expect(await scene.inOrg((t) => t.auditEvent.count())).toBe(0);
    });
  },
);

it('lets someone in through a team, for as long as they are in it', async () => {
  const { otherMember, org, project } = scene;
  const team = await createTeamOf(h, org, [otherMember]);
  await giveTeam(h, org, project.id, team.id);
  const read = async () => (await otherMember.client.call('get', scene.url)).status;
  expect(await read()).toBe(200);
  await scene.inOrg((t) => t.teamMember.deleteMany({ where: { teamId: team.id } }));
  expect(await read()).toBe(404);
});
