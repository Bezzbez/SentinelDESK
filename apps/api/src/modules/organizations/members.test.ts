import type { TenantDb } from '@sentineldesk/database';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { hashToken, newToken } from '../../core/crypto';
import {
  allAtOnce,
  auditOf,
  createTeam,
  isSignedIn,
  memberOf,
  type Person,
  setMember,
  withBrokenAudit,
} from './testing';

const h = createHarness();
let team: Awaited<ReturnType<typeof createTeam>>;
beforeEach(async () => {
  team = await createTeam(h);
});
afterAll(() => h.close());

const at = (person: Person, action = '') =>
  `/orgs/${team.org.slug}/members/${person.membershipId}${action}`;
const act = (by: Person, on: Person, action: 'suspend' | 'restore' | 'end-sessions') =>
  by.client.call('post', at(on, `/${action}`));
const setRole = (by: Person, on: Person, role: string, version = 1) =>
  by.client.call('patch', at(on), { role, version });

describe('members list', () => {
  const list = async (person: Person) =>
    (await person.client.call('get', `/orgs/${team.org.slug}/members`)).body.members as Record<
      string,
      unknown
    >[];

  it('gives members only id, name and role', async () => {
    const members = await list(team.member);
    expect(members).toHaveLength(3);
    for (const row of members) expect(Object.keys(row).sort()).toEqual(['id', 'name', 'role']);
  });

  it.each(['admin', 'manager'] as const)('gives the %s every field', async (role) => {
    const row = (await list(team[role])).find((m) => m.id === team.member.membershipId);
    expect(row).toEqual({
      id: team.member.membershipId,
      name: team.member.user.name,
      role: 'member',
      email: team.member.user.email,
      status: 'active',
      lastSeenAt: expect.stringMatching(/Z$/),
      version: 1,
    });
  });

  it('shows suspended people to admins and managers, but not to members', async () => {
    const gone = await h.createPerson(team.org, 'member');
    await setMember(h, team.org, gone, { status: 'suspended' });
    for (const person of [team.admin, team.manager])
      expect(await list(person)).toContainEqual(
        expect.objectContaining({ id: gone.membershipId, status: 'suspended' }),
      );
    const seen = (await list(team.member)).map((m) => m.id);
    expect(seen).toHaveLength(3);
    expect(seen).not.toContain(gone.membershipId);
  });

  it('takes last seen from the newest session, or null without one', async () => {
    const userId = team.member.user.id;
    const newest = new Date('2030-01-02T03:04:05.000Z');
    await h.db.accounts.session.create({
      data: {
        userId,
        stage: 'full',
        tokenHash: crypto.getRandomValues(new Uint8Array(32)),
        expiresAt: newest,
        lastUsedAt: newest,
      },
    });
    const user = await h.db.accounts.user.create({
      data: { name: 'Never here', email: `${crypto.randomUUID()}@halden.example` },
    });
    await h.db.forOrganization(team.org.id, (t) =>
      t.membership.create({
        data: { organizationId: team.org.id, userId: user.id, role: 'member' },
      }),
    );
    const members = await list(team.admin);
    expect(members.find((m) => m.id === team.member.membershipId)?.lastSeenAt).toBe(
      newest.toISOString(),
    );
    expect(members.find((m) => m.name === 'Never here')?.lastSeenAt).toBeNull();
  });
});

describe('role change', () => {
  it('saves the role, ends the sessions and records who did it', async () => {
    const res = await setRole(team.admin, team.member, 'manager');
    expect(res.body).toMatchObject({ id: team.member.membershipId, role: 'manager', version: 2 });
    expect(await isSignedIn(team.member.client)).toBe(false);
    expect(await isSignedIn(team.manager.client)).toBe(true);
    expect(await auditOf(h, team.org)).toMatchObject([
      {
        action: 'member.role_changed',
        recordType: 'member',
        recordId: team.member.membershipId,
        actorId: team.admin.membershipId,
        actorName: team.admin.user.name,
        changes: { role: { from: 'member', to: 'manager' } },
      },
    ]);
  });

  it('refuses an old version', async () => {
    await setRole(team.admin, team.member, 'manager');
    const res = await setRole(team.admin, team.member, 'admin', 1);
    expect([res.status, res.body.error.code]).toEqual([409, 'CHANGED_MEANWHILE']);
    expect((await memberOf(h, team.org, team.member)).role).toBe('manager');
  });

  it('changes nothing when the role is the same', async () => {
    const res = await setRole(team.admin, team.member, 'member');
    expect([res.status, res.body.version]).toEqual([200, 1]);
    expect(await isSignedIn(team.member.client)).toBe(true);
    expect(await auditOf(h, team.org)).toEqual([]);
  });

  it.each([
    { organizationId: crypto.randomUUID() },
    { userId: crypto.randomUUID() },
    { isPlatformAdmin: true },
  ])('rejects the extra field %o', async (extra) => {
    const body = { role: 'manager', version: 1, ...extra };
    expect((await team.admin.client.call('patch', at(team.member), body)).status).toBe(400);
  });
});

describe('suspend and restore', () => {
  it('locks the person out at once and lets them back after a restore', async () => {
    expect((await act(team.admin, team.member, 'suspend')).body).toMatchObject({
      status: 'suspended',
      version: 2,
    });
    expect((await team.member.client.call('get', `/orgs/${team.org.slug}`)).status).toBe(401);
    expect((await act(team.admin, team.member, 'restore')).body).toMatchObject({
      status: 'active',
      version: 3,
    });
    const events = await auditOf(h, team.org);
    expect(events).toMatchObject([
      { action: 'member.suspended', changes: { status: { from: 'active', to: 'suspended' } } },
      { action: 'member.restored', changes: { status: { from: 'suspended', to: 'active' } } },
    ]);
    for (const event of events) expect(event.actorId).toBe(team.admin.membershipId);
  });

  it('hides the organization from a suspended member who signs in again', async () => {
    await setMember(h, team.org, team.member, { status: 'suspended' });
    expect((await team.member.client.call('get', `/orgs/${team.org.slug}`)).status).toBe(404);
  });

  it('ends the sessions with the suspension, not only the access here', async () => {
    await act(team.admin, team.member, 'suspend');
    expect(await isSignedIn(team.member.client)).toBe(false);
  });

  it('does nothing the second time', async () => {
    await act(team.admin, team.member, 'suspend');
    expect((await act(team.admin, team.member, 'suspend')).body.version).toBe(2);
    await act(team.admin, team.member, 'restore');
    expect((await act(team.admin, team.member, 'restore')).body.version).toBe(3);
    expect(await auditOf(h, team.org)).toHaveLength(2);
  });
});

describe('ending sessions', () => {
  it('signs the person out and records it once', async () => {
    expect((await act(team.admin, team.member, 'end-sessions')).status).toBe(204);
    expect(await isSignedIn(team.member.client)).toBe(false);
    expect((await act(team.admin, team.member, 'end-sessions')).status).toBe(204);
    expect(await auditOf(h, team.org)).toMatchObject([
      {
        action: 'member.sessions_ended',
        recordId: team.member.membershipId,
        actorId: team.admin.membershipId,
      },
    ]);
  });
});

describe('acting on yourself', () => {
  it('is refused, even with another admin present', async () => {
    await h.createPerson(team.org, 'admin');
    const tries = [
      await setRole(team.admin, team.admin, 'member'),
      await act(team.admin, team.admin, 'suspend'),
      await act(team.admin, team.admin, 'restore'),
      await act(team.admin, team.admin, 'end-sessions'),
    ];
    expect(tries.map((r) => r.status)).toEqual([403, 403, 403, 403]);
    expect(await memberOf(h, team.org, team.admin)).toMatchObject({
      role: 'admin',
      status: 'active',
      version: 1,
    });
    expect(await auditOf(h, team.org)).toEqual([]);
  });
});

describe('a caller whose rights change while waiting for the lock', () => {
  let invitationId: string;
  beforeEach(async () => {
    const { id } = await h.db.forOrganization(team.org.id, (t) =>
      t.invitation.create({
        data: {
          organizationId: team.org.id,
          email: `${crypto.randomUUID()}@halden.example`,
          role: 'member',
          tokenHash: hashToken(newToken()),
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    );
    invitationId = id;
  });
  const requests: [string, (by: Person, on: Person) => Promise<{ status: number }>][] = [
    ['change a role', (by, on) => setRole(by, on, 'manager')],
    ['suspend', (by, on) => act(by, on, 'suspend')],
    ['restore', (by, on) => act(by, on, 'restore')],
    ['end sessions', (by, on) => act(by, on, 'end-sessions')],
    [
      'change settings',
      (by) => by.client.call('patch', `/orgs/${team.org.slug}`, { name: 'X', version: 1 }),
    ],
    [
      'invite',
      (by) =>
        by.client.call('post', `/orgs/${team.org.slug}/invitations`, {
          email: `${crypto.randomUUID()}@halden.example`,
          role: 'admin',
        }),
    ],
    [
      'revoke an invitation',
      (by) => by.client.call('post', `/orgs/${team.org.slug}/invitations/${invitationId}/revoke`),
    ],
  ];

  it.each(requests)('cannot %s any more', async (_name, request) => {
    const caller = await h.createPerson(team.org, 'admin');
    const { id } = team.org;
    const meanwhile = {
      demoted: (t: TenantDb) =>
        t.membership.update({ where: { id: caller.membershipId }, data: { role: 'manager' } }),
      suspended: (t: TenantDb) =>
        t.membership.update({
          where: { id: caller.membershipId },
          data: { role: 'admin', status: 'suspended' },
        }),
      'organization suspended': (t: TenantDb) =>
        t.organization.update({ where: { id }, data: { status: 'suspended' } }),
    };
    const statuses: Record<string, number> = {};
    for (const [what, change] of Object.entries(meanwhile)) {
      await setMember(h, team.org, caller, { role: 'admin', status: 'active' });
      const [res] = await allAtOnce(h, team.org, [() => request(caller, team.member)], change);
      statuses[what] = res!.status;
    }
    expect(statuses).toEqual({ demoted: 403, suspended: 404, 'organization suspended': 404 });
    expect(await auditOf(h, team.org)).toEqual([]);
  });
});

describe('the last admin', () => {
  it.each([
    ['demote', (by: Person, on: Person) => setRole(by, on, 'member')],
    ['suspend', (by: Person, on: Person) => act(by, on, 'suspend')],
  ] as const)('stays when two admins %s each other at once', async (_name, change) => {
    const second = await h.createPerson(team.org, 'admin');
    const results = await allAtOnce(h, team.org, [
      () => change(team.admin, second),
      () => change(second, team.admin),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)?.body.error.code).toBe('LAST_ADMIN');
    const admins = await Promise.all([team.admin, second].map((p) => memberOf(h, team.org, p)));
    expect(admins.filter((m) => m.role === 'admin' && m.status === 'active')).toHaveLength(1);
    expect(await auditOf(h, team.org)).toHaveLength(1);
  });

  it('does not count admins who are suspended here or whose account is', async () => {
    const [second, here, everywhere] = await Promise.all(
      Array.from({ length: 3 }, () => h.createPerson(team.org, 'admin')),
    );
    await setMember(h, team.org, here!, { status: 'suspended' });
    await h.db.accounts.user.update({
      where: { id: everywhere!.user.id },
      data: { status: 'suspended' },
    });
    const results = await allAtOnce(h, team.org, [
      () => setRole(team.admin, second!, 'member'),
      () => setRole(second!, team.admin, 'member'),
    ]);
    expect(results.map((r) => r.body.error?.code ?? 'saved').sort()).toEqual([
      'LAST_ADMIN',
      'saved',
    ]);
  });

  it('refuses an admin who lost the role while waiting, even with other admins left', async () => {
    const [second] = await Promise.all([
      h.createPerson(team.org, 'admin'),
      h.createPerson(team.org, 'admin'),
    ]);
    const results = await allAtOnce(h, team.org, [
      () => setRole(team.admin, second, 'member'),
      () => setRole(second, team.admin, 'member'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 403]);
  });

  it('can be demoted once someone else is an admin', async () => {
    const second = await h.createPerson(team.org, 'admin');
    expect((await setRole(team.admin, second, 'member')).status).toBe(200);
  });
});

describe('a failed audit write', () => {
  it.each([
    ['role change', () => setRole(team.admin, team.member, 'manager')],
    ['suspension', () => act(team.admin, team.member, 'suspend')],
    ['end of sessions', () => act(team.admin, team.member, 'end-sessions')],
  ] as const)('undoes the %s and keeps the sessions', async (_name, change) => {
    const res = await withBrokenAudit(`organization_id = '${team.org.id}'`, change);
    expect(res.status).toBe(500);
    expect(await memberOf(h, team.org, team.member)).toMatchObject({
      role: 'member',
      status: 'active',
      version: 1,
    });
    expect(await isSignedIn(team.member.client)).toBe(true);
  });
});
