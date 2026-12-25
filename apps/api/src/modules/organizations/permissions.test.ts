import type { Role } from '@sentineldesk/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Org } from '../../../test/harness';
import { can, type Permission } from '../../core/permissions';
import { organizationRoutes } from './routes';
import { createTeam, type Person } from './testing';

/** docs/permissions.md for the actions of this module. */
const everyone: Role[] = ['admin', 'manager', 'member'];
const actions: {
  name: string;
  method: 'get' | 'post' | 'patch';
  path: string;
  body?: object;
  allowed: Role[];
  ok: number;
  /** Someone new does it each time, because the caller is gone afterwards. */
  once?: boolean;
}[] = [
  { name: 'read the organization', method: 'get', path: '', allowed: everyone, ok: 200 },
  {
    name: 'change its settings',
    method: 'patch',
    path: '',
    body: { version: 1 },
    allowed: ['admin'],
    ok: 200,
  },
  { name: 'list members', method: 'get', path: '/members', allowed: everyone, ok: 200 },
  {
    name: 'change a role',
    method: 'patch',
    path: '/members/:member',
    body: { role: 'member', version: 1 },
    allowed: ['admin'],
    ok: 200,
  },
  {
    name: 'suspend',
    method: 'post',
    path: '/members/:member/suspend',
    allowed: ['admin'],
    ok: 200,
  },
  {
    name: 'restore',
    method: 'post',
    path: '/members/:member/restore',
    allowed: ['admin'],
    ok: 200,
  },
  {
    name: 'end sessions',
    method: 'post',
    path: '/members/:member/end-sessions',
    allowed: ['admin'],
    ok: 204,
  },
  { name: 'list invitations', method: 'get', path: '/invitations', allowed: ['admin'], ok: 200 },
  {
    name: 'invite',
    method: 'post',
    path: '/invitations',
    body: { email: 'new@halden.example', role: 'member' },
    allowed: ['admin'],
    ok: 200,
  },
  {
    name: 'revoke an invitation',
    method: 'post',
    path: '/invitations/:invitation/revoke',
    allowed: ['admin'],
    ok: 204,
  },
  {
    name: 'read what keeps them from leaving',
    method: 'get',
    path: '/leaving',
    allowed: everyone,
    ok: 200,
  },
  { name: 'leave', method: 'post', path: '/leave', allowed: everyone, ok: 204, once: true },
];

it('covers every organization route', () => {
  expect(actions).toHaveLength(
    organizationRoutes.filter((r) => typeof r.access === 'object').length,
  );
});

const h = createHarness();
let org: Org;
let caller: Record<Role, Person>;
let target: Person;
let invitationId: string;
let foreign: Awaited<ReturnType<typeof createTeam>>;
let foreignInvitationId: string;

const inviteTo = async (slug: string, admin: Person) => {
  const res = await admin.client.call('post', `/orgs/${slug}/invitations`, {
    email: `${crypto.randomUUID()}@halden.example`,
    role: 'member',
  });
  return res.body.id as string;
};

beforeAll(async () => {
  const team = await createTeam(h);
  org = team.org;
  caller = team;
  foreign = await createTeam(h);
  target = await h.createPerson(org, 'member');
  invitationId = await inviteTo(org.slug, caller.admin);
  foreignInvitationId = await inviteTo(foreign.org.slug, foreign.admin);
});
afterAll(() => h.close());

const fill = (path: string, member: string, invitation: string) =>
  path.replace(':member', member).replace(':invitation', invitation);
const url = (path: string) => `/orgs/${org.slug}${fill(path, target.membershipId, invitationId)}`;

describe.each(actions)('$name', ({ method, path, body, allowed, ok, once }) => {
  // The service checks again, which would hide a wrong permission on the route.
  it('is declared for exactly these roles on its route', () => {
    const pattern = `/orgs/:org${path.replace(/:member|:invitation/, ':id')}`;
    const found = organizationRoutes.find(
      ({ endpoint }) => endpoint.path === pattern && endpoint.method === method.toUpperCase(),
    );
    const access = found?.access as { organization: Permission };
    expect(everyone.filter((role) => can(role, access.organization))).toEqual(allowed);
  });

  // Refused callers go first, so nothing has changed yet when they try.
  it.each([...everyone].reverse())('as %s', async (role) => {
    const { client } = once ? await h.createPerson(org, role) : caller[role];
    const res = await client.call(method, url(path), body);
    expect(res.status).toBe(allowed.includes(role) ? ok : 403);
    if (res.status === 403) expect(res.body.error.code).toBe('NOT_ALLOWED');
  });

  it('is 401 without a session', async () => {
    expect((await h.newClient().call(method, url(path), body)).status).toBe(401);
  });

  it('is 404 for an admin of another organization and for a platform admin', async () => {
    const platform = await h.createPerson(undefined, 'member', { isPlatformAdmin: true });
    for (const { client } of [foreign.admin, platform])
      expect((await client.call(method, url(path), body)).status).toBe(404);
  });
});

describe.each(actions.filter(({ path }) => path.includes(':')))(
  '$name',
  ({ method, path, body }) => {
    it("is 404 for another organization's record and an unknown one", async () => {
      for (const [member, invitation] of [
        [foreign.member.membershipId, foreignInvitationId],
        [crypto.randomUUID(), crypto.randomUUID()],
      ] as const) {
        const wrong = `/orgs/${org.slug}${fill(path, member, invitation)}`;
        expect((await caller.admin.client.call(method, wrong, body)).status).toBe(404);
      }
    });
  },
);
