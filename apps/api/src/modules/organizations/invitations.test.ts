import type { Role } from '@sentineldesk/contracts';
import type { TenantDb } from '@sentineldesk/database';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, type Org } from '../../../test/harness';
import { hashToken, newToken } from '../../core/crypto';
import { allAtOnce, auditOf, createTeam, type Person, setMember, withBrokenAudit } from './testing';

const h = createHarness();
let team: Awaited<ReturnType<typeof createTeam>>;
let email: string;
beforeEach(async () => {
  team = await createTeam(h);
  email = `${crypto.randomUUID()}@halden.example`;
});
afterAll(() => h.close());

const good = { name: 'Nadia Osei', password: 'violet otter climbs 42 ladders' };

const invite = (to = email, role: Role = 'member') =>
  team.admin.client.call('post', `/orgs/${team.org.slug}/invitations`, { email: to, role });
const list = async () =>
  (await team.admin.client.call('get', `/orgs/${team.org.slug}/invitations`)).body.invitations;
const tokenFor = async (to = email, count = 1) => {
  const mail = await h.waitForMail(to, count);
  return mail.text.match(/\/invitation#([\w-]{43})/)![1]!;
};
const inviteWithToken = async (to = email, role: Role = 'member') => {
  const res = await invite(to, role);
  expect(res.status).toBe(200);
  return tokenFor(to);
};
const open = (token: string, client = h.newClient()) =>
  client.call('post', '/auth/invitation', { token });
const accept = (body: object, client = h.newClient()) =>
  client.call('post', '/auth/invitation/accept', body);
const change = (data: { expiresAt?: Date; revokedAt?: Date }, org: Org = team.org) =>
  h.db.forOrganization(org.id, (t) => t.invitation.updateMany({ where: { email }, data }));
const membershipsOf = (org: Org = team.org) =>
  h.db.forOrganization(org.id, (t) =>
    t.membership.findMany({ where: { user: { email } }, include: { user: true } }),
  );
const suspendOrganization = () =>
  h.db.forOrganization(team.org.id, (t) =>
    t.organization.update({ where: { id: team.org.id }, data: { status: 'suspended' } }),
  );

describe('inviting', () => {
  it('sends a link that works for seven days and stores only its hash', async () => {
    const res = await invite(` ${email.toUpperCase()} `, 'manager');
    expect(res.body).toEqual({
      id: expect.any(String),
      email,
      role: 'manager',
      invitedBy: team.admin.user.name,
      createdAt: expect.any(String),
      expiresAt: expect.any(String),
    });
    const days = (Date.parse(res.body.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);

    const token = await tokenFor();
    const row = await h.db.forOrganization(team.org.id, (t) => t.invitation.findFirstOrThrow());
    expect(Buffer.from(row.tokenHash)).toEqual(Buffer.from(hashToken(token)));
    const events = await auditOf(h, team.org);
    expect(events).toMatchObject([
      {
        action: 'invitation.sent',
        recordId: res.body.id,
        actorId: team.admin.membershipId,
        changes: { email: { from: null, to: email }, role: { from: null, to: 'manager' } },
      },
    ]);
    expect(JSON.stringify([res.body, events])).not.toContain(token);
  });

  it('refuses someone who is already a member', async () => {
    const res = await invite(team.member.user.email);
    expect([res.status, res.body.error.code]).toEqual([409, 'ALREADY_MEMBER']);
  });

  it('refuses a suspended member and says what to do', async () => {
    await setMember(h, team.org, team.member, { status: 'suspended' });
    const res = await invite(team.member.user.email);
    expect([res.status, res.body.error.code]).toEqual([409, 'MEMBER_SUSPENDED']);
    expect(res.body.error.message).toContain('Restore');
    expect(await list()).toEqual([]);
  });

  it('replaces an open invitation to the same email', async () => {
    const first = await inviteWithToken();
    await invite(email, 'manager');
    const second = await tokenFor(email, 2);
    expect((await open(first)).status).toBe(404);
    expect((await open(second)).body.role).toBe('manager');
    expect(await list()).toHaveLength(1);
    expect((await auditOf(h, team.org)).map((e) => e.action)).toEqual([
      'invitation.sent',
      'invitation.revoked',
      'invitation.sent',
    ]);
  });

  it('replaces an expired one without recording a revocation', async () => {
    await invite();
    await change({ expiresAt: new Date(0) });
    expect((await invite()).status).toBe(200);
    expect((await auditOf(h, team.org)).map((e) => e.action)).toEqual([
      'invitation.sent',
      'invitation.sent',
    ]);
  });

  it('leaves one open invitation after parallel requests', async () => {
    const all = await Promise.all(Array.from({ length: 5 }, () => invite()));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await list()).toHaveLength(1);
  });

  it('stops at the daily limit of the organization', async () => {
    for (let i = 0; i < 50; i++) await h.limits.use('inviteOrganization', team.org.id);
    expect((await invite()).status).toBe(429);
    expect(await list()).toEqual([]);
  });

  it.each([
    { organizationId: crypto.randomUUID() },
    { invitedBy: crypto.randomUUID() },
    { role: 'owner' },
  ])('rejects %o in the body', async (extra) => {
    const res = await team.admin.client.call('post', `/orgs/${team.org.slug}/invitations`, {
      email,
      role: 'member',
      ...extra,
    });
    expect(res.status).toBe(400);
  });

  it('sends nothing when the audit event cannot be saved', async () => {
    const res = await withBrokenAudit(`organization_id = '${team.org.id}'`, () => invite());
    expect(res.status).toBe(500);
    expect(await list()).toEqual([]);
    expect(h.outbox.filter((m) => m.to === email)).toEqual([]);
  });
});

describe('listing and revoking', () => {
  it('lists only open invitations', async () => {
    await invite();
    expect(await list()).toMatchObject([{ email, invitedBy: team.admin.user.name }]);
    await change({ expiresAt: new Date(0) });
    expect(await list()).toEqual([]);
    await change({ expiresAt: new Date(Date.now() + 1e6), revokedAt: new Date() });
    expect(await list()).toEqual([]);
  });

  it('revokes once', async () => {
    const { id } = (await invite()).body;
    const token = await tokenFor();
    const revoke = () =>
      team.admin.client.call('post', `/orgs/${team.org.slug}/invitations/${id}/revoke`);
    expect((await revoke()).status).toBe(204);
    expect((await revoke()).status).toBe(204);
    expect((await open(token)).status).toBe(404);
    const revoked = (await auditOf(h, team.org)).filter((e) => e.action === 'invitation.revoked');
    expect(revoked).toMatchObject([{ recordId: id, actorId: team.admin.membershipId }]);
  });

  it('cannot revoke an accepted invitation', async () => {
    const token = await inviteWithToken();
    const [{ id }] = await list();
    await accept({ token, ...good });
    const res = await team.admin.client.call(
      'post',
      `/orgs/${team.org.slug}/invitations/${id}/revoke`,
    );
    expect([res.status, res.body.error.code]).toEqual([409, 'INVITATION_ACCEPTED']);
  });
});

describe('who runs the organization', () => {
  const admins = async (token: string) => (await open(token)).body.admins;

  it('names every active admin, and nobody else', async () => {
    const second = await h.createPerson(team.org, 'admin');
    await h.createPerson(await h.createOrg(), 'admin');
    const token = await inviteWithToken();
    const all = [team.admin, second].map(({ user: { name, email: to } }) => ({ name, email: to }));
    expect(await admins(token)).toEqual(all.sort((a, b) => (a.name < b.name ? -1 : 1)));

    await setMember(h, team.org, second, { status: 'suspended' });
    expect(await admins(token)).toEqual([
      { name: team.admin.user.name, email: team.admin.user.email },
    ]);
  });

  it('says that there is none when nobody can act as one', async () => {
    const token = await inviteWithToken(email, 'admin');
    await h.db.accounts.user.update({
      where: { id: team.admin.user.id },
      data: { status: 'suspended' },
    });
    expect(await admins(token)).toEqual([]);
  });

  it('tells nothing to someone whose link no longer works', async () => {
    const token = await inviteWithToken();
    await change({ revokedAt: new Date() });
    for (const dead of [token, newToken()]) {
      const res = await open(dead);
      expect(res.status).toBe(404);
      expect(res.text).not.toContain(team.admin.user.email);
    }
  });
});

describe('opening a link', () => {
  it('shows what the invitation is for', async () => {
    const token = await inviteWithToken(email, 'manager');
    const res = await open(token);
    expect([res.status, res.body]).toEqual([
      200,
      {
        id: expect.any(String),
        organization: team.org.name,
        email,
        role: 'manager',
        hasAccount: false,
        admins: [{ name: team.admin.user.name, email: team.admin.user.email }],
      },
    ]);
    await h.db.accounts.user.create({ data: { name: 'Has one', email } });
    expect((await open(token)).body.hasAccount).toBe(true);
  });

  it('gives one answer for every link that does not work', async () => {
    const answers: unknown[] = [];
    const record = async (token: string) => {
      for (const res of [await open(token), await accept({ token, ...good })])
        answers.push({ status: res.status, ...res.body.error, requestId: '' });
    };
    await record(newToken());
    const token = await inviteWithToken();
    await change({ expiresAt: new Date(0) });
    await record(token);
    await change({ expiresAt: new Date(Date.now() + 1e6), revokedAt: new Date() });
    await record(token);

    const other = `${crypto.randomUUID()}@halden.example`;
    const used = await inviteWithToken(other);
    expect((await accept({ token: used, ...good })).status).toBe(200);
    await record(used);

    const third = `${crypto.randomUUID()}@halden.example`;
    const paused = await inviteWithToken(third);
    await suspendOrganization();
    await record(paused);

    expect(answers).toHaveLength(10);
    expect(new Set(answers.map((a) => JSON.stringify(a))).size).toBe(1);
    expect(answers[0]).toMatchObject({ status: 404, code: 'INVITATION_INVALID' });
  });

  it('limits how many links one address can try', async () => {
    const client = h.newClient();
    for (let i = 0; i < 30; i++) await h.limits.use('tokenIp', client.ip);
    expect((await open(newToken(), client)).status).toBe(429);
    expect((await accept({ token: newToken() }, client)).status).toBe(429);
  });
});

describe('accepting without an account', () => {
  it('creates the account and the membership, and does not sign in', async () => {
    const token = await inviteWithToken(email, 'manager');
    const client = h.newClient();
    const res = await accept({ token, ...good }, client);
    expect([res.status, res.body]).toEqual([200, { slug: team.org.slug }]);
    expect(client.cookie).toBe('');

    const [member, ...others] = await membershipsOf();
    expect(others).toEqual([]);
    expect(member).toMatchObject({
      role: 'manager',
      status: 'active',
      user: { name: good.name, isPlatformAdmin: false },
    });
    expect(member!.user.passwordHash).toMatch(/^\$argon2id\$/);
    expect((await auditOf(h, team.org)).at(-1)).toMatchObject({
      action: 'invitation.accepted',
      actorId: member!.id,
      actorName: good.name,
    });
  });

  it('lets the same browser add an authenticator app without another email', async () => {
    const token = await inviteWithToken();
    const [client, elsewhere] = [h.newClient(), h.newClient()];
    await accept({ token, ...good }, client);
    const signIn = { email, password: good.password };
    const start = async (browser: typeof client) => {
      await browser.call('post', '/auth/sign-in', signIn);
      return (await browser.call('post', '/auth/setup')).status;
    };
    expect(await start(elsewhere)).toBe(403);
    expect(await start(client)).toBe(200);
    // Once: signing in again is no longer "just now".
    expect(await start(client)).toBe(403);
  });

  it('asks for the missing fields', async () => {
    const token = await inviteWithToken();
    const res = await accept({ token });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['name', 'password']);
    const onlyName = await accept({ token, name: good.name });
    expect(Object.keys(onlyName.body.error.fields)).toEqual(['password']);
    expect((await open(token)).status).toBe(200);
  });

  it("refuses a password made of the person's or the organization's name", async () => {
    const token = await inviteWithToken();
    for (const password of ['nadiaosei1234', `${team.org.name} 1`]) {
      const res = await accept({ token, name: good.name, password });
      expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['password']]);
    }
    expect(await h.db.accounts.user.findUnique({ where: { email } })).toBeNull();
  });

  it.each([
    { role: 'admin' },
    { organizationId: crypto.randomUUID() },
    { isPlatformAdmin: true },
    { email: 'x@y.example' },
  ])('rejects the extra field %o', async (extra) => {
    const token = await inviteWithToken();
    expect((await accept({ token, ...good, ...extra })).status).toBe(400);
    expect(await membershipsOf()).toEqual([]);
  });

  it('gives one membership to parallel accepts', async () => {
    const token = await inviteWithToken();
    const results = await allAtOnce(
      h,
      team.org,
      Array.from({ length: 4 }, () => () => accept({ token, ...good })),
    );
    const dead = 'INVITATION_INVALID';
    expect(results.map((r) => r.body.error?.code ?? 'joined').sort()).toEqual([
      dead,
      dead,
      dead,
      'joined',
    ]);
    expect(await membershipsOf()).toHaveLength(1);
    expect(
      (await auditOf(h, team.org)).filter((e) => e.action === 'invitation.accepted'),
    ).toHaveLength(1);
  });

  it('creates one account when two organizations are accepted at once', async () => {
    const other = await createTeam(h);
    const first = await inviteWithToken();
    await other.admin.client.call('post', `/orgs/${other.org.slug}/invitations`, {
      email,
      role: 'member',
    });
    const second = await tokenFor(email, 2);
    const results = await Promise.all([
      accept({ token: first, ...good }),
      accept({ token: second, ...good }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    const members = [...(await membershipsOf()), ...(await membershipsOf(other.org))];
    expect(members).toHaveLength(1);
  });

  it('leaves no account behind when the audit event cannot be saved', async () => {
    const token = await inviteWithToken();
    const res = await withBrokenAudit(`organization_id = '${team.org.id}'`, () =>
      accept({ token, ...good }),
    );
    expect(res.status).toBe(500);
    expect(await h.db.accounts.user.findUnique({ where: { email } })).toBeNull();
    expect((await open(token)).status).toBe(200);
  });
});

describe('keeping an invitation while its owner signs in', () => {
  const name = '__Host-invitation';
  const cookies = (res: { headers: Record<string, unknown> }) =>
    ([] as string[]).concat((res.headers['set-cookie'] as string[]) ?? []);
  const codeOf = (res: Awaited<ReturnType<typeof accept>>) => [res.status, res.body.error?.code];
  let person: Person;
  let token: string;
  /** The person's browser, before they signed in. */
  let browser: ReturnType<typeof h.newClient>;
  const signIn = () => (browser.cookie = person.client.cookie);
  beforeEach(async () => {
    person = await h.createPerson();
    email = person.user.email;
    token = await inviteWithToken();
    browser = h.newClient();
  });

  it('puts it where no script can read it, and never in an answer', async () => {
    const res = await open(token, browser);
    expect(cookies(res)).toEqual([
      `${name}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=1800`,
    ]);
    const again = await browser.call('post', '/auth/invitation', {});
    expect(again.body).toEqual(res.body);
    expect(cookies(again)).toEqual([]);
    expect(res.text + again.text).not.toContain(token);
    expect(h.logs.join('')).not.toContain(token);
  });

  it('is accepted after signing in, and then forgotten', async () => {
    const { id } = (await open(token, browser)).body;
    // The cookie alone lets nobody in.
    expect(codeOf(await accept({ id }, browser))).toEqual([401, 'SIGN_IN_TO_ACCEPT']);
    const stranger = await h.createPerson();
    browser.cookie = stranger.client.cookie;
    expect(codeOf(await accept({ id }, browser))).toEqual([401, 'SIGN_IN_TO_ACCEPT']);
    expect(browser.others.has(name)).toBe(true);

    signIn();
    const joined = await accept({ id }, browser);
    expect([joined.status, joined.body]).toEqual([200, { slug: team.org.slug }]);
    expect(browser.others.has(name)).toBe(false);
    expect(codeOf(await accept({ id }, browser))).toEqual([404, 'INVITATION_NOT_KEPT']);
  });

  it('is not kept for someone who has no account to sign in to', async () => {
    const other = `${crypto.randomUUID()}@halden.example`;
    const res = await open(await inviteWithToken(other), browser);
    expect([res.body.hasAccount, cookies(res)]).toEqual([false, []]);
  });

  it('joins only the organization that was shown', async () => {
    const first = (await open(token, browser)).body.id;
    const elsewhere = await createTeam(h);
    await elsewhere.admin.client.call('post', `/orgs/${elsewhere.org.slug}/invitations`, {
      email,
      role: 'member',
    });
    // In another tab of the same browser.
    await open(await tokenFor(email, 2), browser);
    signIn();
    expect(codeOf(await accept({ id: first }, browser))).toEqual([409, 'OTHER_INVITATION']);
    expect([...(await membershipsOf()), ...(await membershipsOf(elsewhere.org))]).toEqual([]);
  });

  it('is forgotten when it no longer works', async () => {
    const { id } = (await open(token, browser)).body;
    signIn();
    await change({ revokedAt: new Date() });
    expect(codeOf(await accept({ id }, browser))).toEqual([404, 'INVITATION_INVALID']);
    expect(browser.others.has(name)).toBe(false);
  });

  it('is forgotten when someone signs out, unless they switch to the invited account', async () => {
    const stranger = await h.createPerson();
    await open(token, browser);
    browser.cookie = stranger.client.cookie;
    const switching = await browser.call('post', '/auth/sign-out', { keepInvitation: true });
    expect([switching.status, browser.cookie, browser.others.get(name)]).toEqual([204, '', token]);
    signIn();
    expect((await browser.call('post', '/auth/sign-out')).status).toBe(204);
    expect(browser.others.has(name)).toBe(false);
  });

  it('reads nothing but a token from the cookie, and needs exactly one of the two', async () => {
    signIn();
    for (const strange of ['x', '<script>', `${token}x`]) {
      browser.others.set(name, strange);
      const res = await browser.call('post', '/auth/invitation', {});
      expect(codeOf(res)).toEqual([404, 'INVITATION_NOT_KEPT']);
    }
    browser.others.set(name, token);
    const { id } = (await browser.call('post', '/auth/invitation', {})).body;
    for (const body of [{}, { token, id }, { name: good.name }])
      expect((await accept(body, browser)).status).toBe(400);
    expect(await membershipsOf()).toEqual([]);
  });
});

describe('accepting with an account', () => {
  let person: Person;
  let token: string;
  beforeEach(async () => {
    person = await h.createPerson(undefined, 'member', { passwordHash: 'unchanged' });
    email = person.user.email;
    token = await inviteWithToken();
  });
  const refused = { status: 401, code: 'SIGN_IN_TO_ACCEPT' };
  const outcome = (res: Awaited<ReturnType<typeof accept>>) => ({
    status: res.status,
    code: res.body.error?.code,
  });

  it('needs a full session of that same person', async () => {
    expect(outcome(await accept({ token, ...good }))).toEqual(refused);
    const stranger = await h.createPerson();
    for (const { client } of [team.manager, stranger])
      expect(outcome(await accept({ token }, client))).toEqual(refused);
    expect((await stranger.client.call('get', `/orgs/${team.org.slug}`)).status).toBe(404);
    await h.db.accounts.session.updateMany({
      where: { userId: person.user.id },
      data: { stage: 'code' },
    });
    expect(outcome(await accept({ token }, person.client))).toEqual(refused);
    expect(await membershipsOf()).toEqual([]);
  });

  it('joins, and never changes the existing name or password', async () => {
    expect((await accept({ token, ...good }, person.client)).status).toBe(200);
    const [member] = await membershipsOf();
    expect(member!.user).toMatchObject({ name: person.user.name, passwordHash: 'unchanged' });
    expect((await person.client.call('get', `/orgs/${team.org.slug}`)).status).toBe(200);
    expect((await auditOf(h, team.org)).at(-1)).toMatchObject({
      actorId: member!.id,
      actorName: person.user.name,
    });
  });

  it('gives one membership to parallel accepts', async () => {
    const results = await allAtOnce(
      h,
      team.org,
      Array.from({ length: 4 }, () => () => accept({ token }, person.client)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 404, 404, 404]);
    expect(await membershipsOf()).toHaveLength(1);
  });

  it.each([
    [
      'the invitation is revoked',
      (t: TenantDb) => t.invitation.updateMany({ data: { revokedAt: new Date() } }),
    ],
    [
      'the organization is suspended',
      (t: TenantDb) => t.organization.updateMany({ data: { status: 'suspended' } }),
    ],
  ] as const)('is refused when %s while waiting', async (_name, meanwhile) => {
    const [res] = await allAtOnce(h, team.org, [() => accept({ token }, person.client)], meanwhile);
    expect(outcome(res!)).toEqual({ status: 404, code: 'INVITATION_INVALID' });
    expect(await membershipsOf()).toEqual([]);
  });

  it('never brings back a suspended membership', async () => {
    await h.db.forOrganization(team.org.id, (t) =>
      t.membership.create({
        data: {
          organizationId: team.org.id,
          userId: person.user.id,
          role: 'member',
          status: 'suspended',
        },
      }),
    );
    expect(outcome(await accept({ token }, person.client))).toEqual({
      status: 404,
      code: 'INVITATION_INVALID',
    });
    expect(await membershipsOf()).toMatchObject([{ status: 'suspended', version: 1 }]);
  });
});

describe('logs', () => {
  it('never contain a token, an email address or a password', async () => {
    const token = await inviteWithToken();
    await open(token);
    await accept({ token, ...good });
    await open(token);
    const all = h.logs.join('');
    expect(all).toContain('/auth/invitation/accept');
    for (const secret of [token, email, good.password]) expect(all).not.toContain(secret);
  });
});
