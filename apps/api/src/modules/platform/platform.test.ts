import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import {
  allAtOnce,
  auditOf,
  createTeam,
  type Person,
  withBrokenAudit,
} from '../organizations/testing';

const h = createHarness();
let platform: Person;
let team: Awaited<ReturnType<typeof createTeam>>;
beforeAll(async () => {
  platform = await h.createPerson(undefined, 'member', { isPlatformAdmin: true });
  team = await createTeam(h);
});
afterAll(() => h.close());

const wanted = () => {
  const tag = crypto.randomUUID().slice(0, 8);
  return { name: `New ${tag}`, slug: `new-${tag}`, adminEmail: `${tag}@halden.example` };
};
const create = (body: object, by = platform) => by.client.call('post', '/platform/orgs', body);
const set = (id: string, action: 'suspend' | 'restore', by = platform) =>
  by.client.call('post', `/platform/orgs/${id}/${action}`);
const fromPlatform = { actorId: null, actorName: 'SentinelDesk platform' };

describe('who may use the platform routes', () => {
  const requests = () =>
    [
      ['get', '/platform/orgs', undefined],
      ['post', '/platform/orgs', wanted()],
      ['post', `/platform/orgs/${team.org.id}/invite-admin`, { email: 'x@halden.example' }],
      ['post', `/platform/orgs/${team.org.id}/suspend`, undefined],
      ['post', `/platform/orgs/${team.org.id}/restore`, undefined],
    ] as const;

  it('is 401 without a session', async () => {
    for (const [method, path, body] of requests())
      expect((await h.newClient().call(method, path, body)).status).toBe(401);
  });

  // 404 and not 403: core hides these routes from everyone else.
  it('is 404 for everyone who is not a platform admin, organization admins included', async () => {
    for (const { client } of [team.admin, team.manager, team.member])
      for (const [method, path, body] of requests())
        expect((await client.call(method, path, body)).status).toBe(404);
    expect(await auditOf(h, team.org)).toEqual([]);
  });

  it('gives a platform admin nothing inside an organization', async () => {
    for (const path of ['', '/members', '/invitations'])
      expect((await platform.client.call('get', `/orgs/${team.org.slug}${path}`)).status).toBe(404);
  });
});

describe('creating an organization', () => {
  it('invites its first admin and records both as the platform', async () => {
    const body = wanted();
    const res = await create(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: body.name,
      slug: body.slug,
      status: 'active',
      createdAt: expect.any(String),
      waitingForAdmin: true,
    });
    const events = await auditOf(h, res.body);
    expect(events).toMatchObject([
      { action: 'organization.created', recordId: res.body.id, ...fromPlatform },
      { action: 'invitation.sent', ...fromPlatform },
    ]);

    const mail = await h.waitForMail(body.adminEmail);
    const token = mail.text.match(/\/invitation#([\w-]{43})/)![1]!;
    expect(JSON.stringify([res.body, events, h.logs])).not.toContain(token);
    const accepted = await h.newClient().call('post', '/auth/invitation/accept', {
      token,
      name: 'Nadia Osei',
      password: 'violet otter climbs 42 ladders',
    });
    expect(accepted.body).toEqual({ slug: body.slug });
    const [member] = await h.db.forOrganization(res.body.id, (t) => t.membership.findMany());
    expect(member?.role).toBe('admin');
  });

  it('is in the list', async () => {
    const { body } = await create(wanted());
    const listed = await platform.client.call('get', `/platform/orgs?search=${body.slug}`);
    expect(listed.body.organizations).toContainEqual(body);
  });

  it('is found by name or address, page after page', async () => {
    const tag = crypto.randomUUID().slice(0, 8);
    const names = [`${tag} Ärla`, `${tag} Birch`, `${tag} Cedar`];
    for (const name of names) await create({ ...wanted(), name });
    const list = async (query: string) =>
      (await platform.client.call('get', `/platform/orgs?${query}`)).body as {
        organizations: { id: string; name: string; slug: string }[];
        next: string | null;
      };
    const first = await list(`search=${tag}&limit=2`);
    expect(first.organizations.map(({ name }) => name)).toEqual(names.slice(0, 2));
    // The place is a name, so it stays when that organization gets another one.
    await h.db.forOrganization(first.organizations[1]!.id, (t) =>
      t.organization.update({
        where: { id: first.organizations[1]!.id },
        data: { name: `${tag} Zelkova` },
      }),
    );
    const rest = await list(`search=${tag}&limit=2&cursor=${first.next}`);
    expect(rest.organizations.map(({ name }) => name)).toEqual([names[2], `${tag} Zelkova`]);
    expect(rest.next).toBeNull();
    const { slug, name } = rest.organizations[0]!;
    const found = await list(`search=${encodeURIComponent(`${slug} CEDAR`)}`);
    expect(found.organizations.map((one) => one.name)).toEqual([name]);
    expect((await platform.client.call('get', '/platform/orgs?cursor=x')).status).toBe(400);
  });

  it('refuses a slug that is taken, also in parallel', async () => {
    const body = wanted();
    const both = await Promise.all([create(body), create(body)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const refused = both.find((r) => r.status === 409)!;
    expect(refused.body.error).toMatchObject({
      code: 'SLUG_TAKEN',
      fields: { slug: expect.any(String) },
    });
    await h.waitForMail(body.adminEmail);
    expect(h.outbox.filter((m) => m.to === body.adminEmail)).toHaveLength(1);
  });

  it.each([{ id: crypto.randomUUID() }, { status: 'suspended' }, { isPlatformAdmin: true }])(
    'rejects the extra field %o',
    async (extra) => expect((await create({ ...wanted(), ...extra })).status).toBe(400),
  );

  it('is undone when the audit event cannot be saved', async () => {
    const body = wanted();
    const res = await withBrokenAudit(`changes->'slug'->>'to' = '${body.slug}'`, () =>
      create(body),
    );
    expect(res.status).toBe(500);
    const found = await h.db.forPlatform((t) =>
      t.organization.findUnique({ where: { slug: body.slug } }),
    );
    expect(found).toBeNull();
    expect(h.outbox.filter((m) => m.to === body.adminEmail)).toEqual([]);
  });
});

describe("sending the first admin's invitation again", () => {
  const good = { name: 'Nadia Osei', password: 'violet otter climbs 42 ladders' };
  const tokenFor = async (to: string, count = 1) =>
    (await h.waitForMail(to, count)).text.match(/\/invitation#([\w-]{43})/)![1]!;
  const resend = (id: string, email: string, extra: object = {}) =>
    platform.client.call('post', `/platform/orgs/${id}/invite-admin`, { email, ...extra });
  const open = (token: string) => h.newClient().call('post', '/auth/invitation', { token });
  const accept = (token: string) =>
    h.newClient().call('post', '/auth/invitation/accept', { token, ...good });
  const outcome = (res: Awaited<ReturnType<typeof resend>>) => [res.status, res.body.error?.code];
  const membersOf = (id: string) => h.db.forOrganization(id, (t) => t.membership.findMany());
  const isWaiting = async ({ slug }: { slug: string }) => {
    const { body } = await platform.client.call('get', `/platform/orgs?search=${slug}`);
    expect(body.organizations).toHaveLength(1);
    return body.organizations[0].waitingForAdmin as boolean;
  };
  const start = async () => {
    const { adminEmail, ...rest } = wanted();
    const org = (await create({ ...rest, adminEmail })).body as {
      id: string;
      slug: string;
      name: string;
    };
    return { org, email: adminEmail, token: await tokenFor(adminEmail) };
  };
  const other = () => `${crypto.randomUUID()}@halden.example`;

  it('works while waiting, for the same or another email, and stops every older link', async () => {
    const { org, email, token } = await start();
    expect((await resend(org.id, email)).status).toBe(204);
    const second = await tokenFor(email, 2);
    const corrected = other();
    expect((await resend(org.id, corrected)).status).toBe(204);
    const third = await tokenFor(corrected);

    for (const dead of [token, second]) expect((await open(dead)).status).toBe(404);
    expect((await open(third)).body).toMatchObject({ email: corrected, role: 'admin' });
    const events = await auditOf(h, org);
    expect(events.map((e) => e.action)).toEqual([
      'organization.created',
      'invitation.sent',
      'invitation.revoked',
      'invitation.sent',
      'invitation.revoked',
      'invitation.sent',
    ]);
    for (const event of events) expect(event).toMatchObject(fromPlatform);
    for (const secret of [token, second, third])
      expect(JSON.stringify([events, h.logs])).not.toContain(secret);
  });

  it('works after the first invitation expired', async () => {
    const { org, email, token } = await start();
    await h.db.forOrganization(org.id, (t) =>
      t.invitation.updateMany({ data: { expiresAt: new Date(0) } }),
    );
    expect((await resend(org.id, email)).status).toBe(204);
    expect((await open(token)).status).toBe(404);
    expect((await open(await tokenFor(email, 2))).status).toBe(200);
  });

  it('is refused for good once someone joined, even if they are suspended later', async () => {
    const { org, token } = await start();
    expect(await isWaiting(org)).toBe(true);
    expect((await accept(token)).status).toBe(200);
    expect(await isWaiting(org)).toBe(false);
    expect(outcome(await resend(org.id, other()))).toEqual([409, 'ALREADY_STARTED']);

    await h.db.forOrganization(org.id, (t) =>
      t.membership.updateMany({ data: { status: 'suspended' } }),
    );
    expect(await isWaiting(org)).toBe(false);
    const late = other();
    expect(outcome(await resend(org.id, late))).toEqual([409, 'ALREADY_STARTED']);
    expect(h.outbox.filter((m) => m.to === late)).toEqual([]);
  });

  it.each([
    ['a member exists but the timestamp is missing', { activatedAt: null }, true],
    ['the timestamp is set but no member exists', { activatedAt: new Date() }, false],
  ] as const)('is refused when %s', async (_name, data, withMember) => {
    const { org } = await start();
    if (withMember) await h.createPerson(org, 'member');
    await h.db.forOrganization(org.id, (t) =>
      t.organization.update({ where: { id: org.id }, data }),
    );
    expect(outcome(await resend(org.id, other()))).toEqual([409, 'ALREADY_STARTED']);
  });

  it('is refused while the organization is suspended', async () => {
    const { org, email } = await start();
    await set(org.id, 'suspend');
    expect(outcome(await resend(org.id, email))).toEqual([409, 'ORGANIZATION_SUSPENDED']);
  });

  it('is 404 for an unknown id and 400 for extra fields', async () => {
    expect((await resend(crypto.randomUUID(), other())).status).toBe(404);
    const { org, email } = await start();
    expect((await resend(org.id, email, { role: 'admin' })).status).toBe(400);
  });

  it('stops at the daily limit and leaves the old link working', async () => {
    const { org, email, token } = await start();
    for (let i = 0; i < 50; i++) await h.limits.use('inviteOrganization', org.id);
    expect((await resend(org.id, email)).status).toBe(429);
    expect((await open(token)).status).toBe(200);
  });

  it('is undone when the audit event cannot be saved', async () => {
    const { org, email, token } = await start();
    const res = await withBrokenAudit(`organization_id = '${org.id}'`, () => resend(org.id, email));
    expect(res.status).toBe(500);
    expect((await open(token)).status).toBe(200);
    expect(h.outbox.filter((m) => m.to === email)).toHaveLength(1);
  });

  it('is refused when the first person joins while it waits for the lock', async () => {
    const { org } = await start();
    const { user } = await h.createPerson();
    const next = other();
    const [res] = await allAtOnce(h, org, [() => resend(org.id, next)], async (t) => {
      await t.membership.create({
        data: { organizationId: org.id, userId: user.id, role: 'admin' },
      });
      await t.organization.update({ where: { id: org.id }, data: { activatedAt: new Date() } });
    });
    expect(outcome(res!)).toEqual([409, 'ALREADY_STARTED']);
    expect(h.outbox.filter((m) => m.to === next)).toEqual([]);
  });

  // Which request gets the lock first is up to the database, so both endings are checked.
  it.each([1, 2, 3, 4])(
    'never leaves two ways in when someone accepts meanwhile (%i)',
    async () => {
      const { org, token } = await start();
      const next = other();
      const [accepted, resent] = await allAtOnce(h, org, [
        () => accept(token),
        () => resend(org.id, next),
      ]);
      const members = await membersOf(org.id);
      if (accepted!.status === 200) {
        expect(outcome(resent!)).toEqual([409, 'ALREADY_STARTED']);
        expect(members).toHaveLength(1);
        expect(h.outbox.filter((m) => m.to === next)).toEqual([]);
      } else {
        expect(outcome(accepted!)).toEqual([404, 'INVITATION_INVALID']);
        expect(resent!.status).toBe(204);
        expect(members).toEqual([]);
        expect((await open(await tokenFor(next))).status).toBe(200);
      }
      expect((await open(token)).status).toBe(404);
    },
  );
});

describe('suspending and restoring an organization', () => {
  it('hides it from its members until it is restored', async () => {
    const { org, admin, member } = await createTeam(h);
    const statuses = async () =>
      Promise.all(
        [admin, member].map(async (p) => (await p.client.call('get', `/orgs/${org.slug}`)).status),
      );

    expect((await set(org.id, 'suspend')).body).toMatchObject({ id: org.id, status: 'suspended' });
    expect(await statuses()).toEqual([404, 404]);
    expect((await set(org.id, 'suspend')).body.status).toBe('suspended');
    expect((await set(org.id, 'restore')).body.status).toBe('active');
    expect(await statuses()).toEqual([200, 200]);
    expect((await set(org.id, 'restore')).status).toBe(200);

    expect(await auditOf(h, org)).toMatchObject([
      {
        action: 'organization.suspended',
        changes: { status: { from: 'active', to: 'suspended' } },
        ...fromPlatform,
      },
      {
        action: 'organization.restored',
        changes: { status: { from: 'suspended', to: 'active' } },
        ...fromPlatform,
      },
    ]);
  });

  it('is 404 for an unknown id', async () => {
    for (const action of ['suspend', 'restore'] as const)
      expect((await set(crypto.randomUUID(), action)).status).toBe(404);
  });

  it('is undone when the audit event cannot be saved', async () => {
    const { org, admin } = await createTeam(h);
    const res = await withBrokenAudit(`organization_id = '${org.id}'`, () =>
      set(org.id, 'suspend'),
    );
    expect(res.status).toBe(500);
    expect((await admin.client.call('get', `/orgs/${org.slug}`)).status).toBe(200);
  });
});
