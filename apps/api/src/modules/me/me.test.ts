import { afterAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { startSession } from '../../core/sessions';
import { accountKit } from '../auth/fixtures';
import { issueResetToken } from '../auth/reset';

const h = createHarness();
const kit = accountKit(h);
afterAll(() => h.close());

type Person = Awaited<ReturnType<typeof kit.person>>;
const anotherSession = async ({ user }: Person) =>
  kit.withCookie(
    `__Host-session=${await startSession(h.db.accounts, user.id, 'full', 'Other browser')}`,
  );
const works = async (client: Person['client']) => (await client.call('get', '/me')).status === 200;
const listed = async (client: Person['client']) =>
  (await client.call('get', '/me/sessions')).body.sessions as {
    id: string;
    userAgent: string;
    current: boolean;
  }[];

describe('GET /me', () => {
  it('lists only active memberships in active organizations', async () => {
    const [active, closed, left, foreign] = await Promise.all(
      [1, 2, 3, 4].map(() => h.createOrg()),
    );
    const { user, client, membershipId } = await kit.person(active, 'manager');
    await kit.person(foreign, 'admin');
    await h.db.forOrganization(closed!.id, async (t) => {
      await t.membership.create({
        data: { organizationId: closed!.id, userId: user.id, role: 'admin' },
      });
      await t.organization.update({ where: { id: closed!.id }, data: { status: 'suspended' } });
    });
    await h.db.forOrganization(left!.id, (t) =>
      t.membership.create({
        data: { organizationId: left!.id, userId: user.id, role: 'admin', status: 'suspended' },
      }),
    );
    expect((await client.call('get', '/me')).body).toEqual({
      stage: 'full',
      user: { id: user.id, name: user.name, email: user.email, isPlatformAdmin: false },
      organizations: [{ name: active!.name, slug: active!.slug, role: 'manager', membershipId }],
    });
  });

  it('shows no organizations before sign-in is finished', async () => {
    const client = await kit.passwordStep(await kit.person(await h.createOrg(), 'admin'));
    expect((await client.call('get', '/me')).body).toMatchObject({
      stage: 'setup',
      organizations: [],
    });
  });

  it('needs a session', async () => {
    expect((await h.newClient().call('get', '/me')).status).toBe(401);
    expect(
      (await kit.withCookie(`__Host-session=${'a'.repeat(43)}`).call('get', '/me')).status,
    ).toBe(401);
  });
});

describe('PATCH /me', () => {
  it('changes the name and nothing else', async () => {
    const { client, user } = await kit.person();
    expect((await client.call('patch', '/me', { name: '  Noor Aziz ' })).body.user.name).toBe(
      'Noor Aziz',
    );
    for (const extra of [
      { email: 'x@halden.example' },
      { isPlatformAdmin: true },
      { id: user.id },
      { status: 'active' },
    ])
      expect((await client.call('patch', '/me', { name: 'Changed', ...extra })).status).toBe(400);
    expect((await client.call('get', '/me')).body.user).toEqual({
      id: user.id,
      name: 'Noor Aziz',
      email: user.email,
      isPlatformAdmin: false,
    });
  });
});

describe('changing the password', () => {
  const change = (
    client: Person['client'],
    currentPassword: string,
    newPassword: string,
    extra = {},
  ) => client.call('post', '/me/password', { currentPassword, newPassword, ...extra });

  it('ends other sessions, renews this one, cancels reset links and sends a notice', async () => {
    const who = await kit.person();
    const other = await anotherSession(who);
    const old = who.client.cookie;
    const token = await issueResetToken(h.db.accounts, who.user.id);
    kit.remember(token);
    const password = kit.newPassword();
    expect((await change(who.client, who.password, password)).status).toBe(204);
    expect(who.client.cookie).not.toBe(old);
    expect([await works(who.client), await works(other), await works(kit.withCookie(old))]).toEqual(
      [true, false, false],
    );
    expect(
      (
        await h
          .newClient()
          .call('post', '/auth/password-reset/confirm', { token, password: kit.newPassword() })
      ).status,
    ).toBe(400);
    expect((await kit.signIn(h.newClient(), who.user.email, who.password)).status).toBe(401);
    expect((await kit.signIn(h.newClient(), who.user.email, password)).status).toBe(200);
    const notice = await h.waitForMail(who.user.email);
    expect(notice.subject).toContain('password was changed');
    expect(notice.text).not.toContain(password);
    expect(await kit.events(who.user.id)).toContain('password_changed');
  });

  it('needs the current password and a good new one', async () => {
    const org = await h.createOrg();
    const { client, user, password } = await kit.person(org);
    const wrong = await change(client, kit.newPassword(), kit.newPassword());
    expect([wrong.status, wrong.body.error.code, Object.keys(wrong.body.error.fields)]).toEqual([
      400,
      'WRONG_PASSWORD',
      ['currentPassword'],
    ]);
    expect(await kit.events(user.id)).toEqual(['password_check_failed']);
    for (const bad of ['short', 'password1234', `${user.name}!!!!!`, `${org.name}-2026`]) {
      const res = await change(client, password, bad);
      expect([res.status, Object.keys(res.body.error.fields)], bad).toEqual([400, ['newPassword']]);
    }
    expect((await change(client, password, kit.newPassword(), { userId: user.id })).status).toBe(
      400,
    );
    expect((await kit.signIn(h.newClient(), user.email, password)).status).toBe(200);
  });

  it('happens once when two changes race', async () => {
    const who = await kit.person();
    const { cookie } = who.client;
    const passwords = [kit.newPassword(), kit.newPassword()];
    const statuses = (
      await Promise.all(passwords.map((p) => change(kit.withCookie(cookie), who.password, p)))
    ).map((r) => r.status);
    expect(statuses.filter((status) => status === 204)).toHaveLength(1);
    const winner = passwords[statuses.indexOf(204)]!;
    expect((await kit.signIn(h.newClient(), who.user.email, winner)).status).toBe(200);
  });

  it('shares 5 wrong attempts between everything that asks for the password', async () => {
    const { client, user, password } = await kit.person();
    const wrongPassword = kit.newPassword();
    const paths = ['/me/recovery-codes', '/me/sessions/end'];
    const bodies = [{ password: wrongPassword, code: '000000' }, { password: wrongPassword }];
    const tries = await Promise.all(
      [0, 1, 2, 3, 4, 5, 6].map((i) => client.call('post', paths[i % 2]!, bodies[i % 2])),
    );
    expect(tries.map((res) => res.status).sort()).toEqual([400, 400, 400, 400, 400, 429, 429]);
    expect((await change(client, password, kit.newPassword())).status).toBe(429);
    expect(await kit.events(user.id)).toEqual(Array(5).fill('password_check_failed'));
  });
});

describe('recovery codes', () => {
  it('are replaced after the password and a code, with a new session id', async () => {
    const who = await kit.personWithApp();
    const old = who.client.cookie;
    const renew = (code: string) =>
      who.client.call('post', '/me/recovery-codes', { password: who.password, code });
    const refused = await renew('000000');
    expect([refused.status, refused.body.error.code]).toEqual([400, 'WRONG_CODE']);
    const first = await renew(kit.code(who.secret));
    const spare = first.body.recoveryCodes[1] as string;
    const second = await renew(spare);
    expect([first.status, second.status]).toEqual([200, 200]);
    kit.remember(...first.body.recoveryCodes, ...second.body.recoveryCodes);
    expect(await works(kit.withCookie(old))).toBe(false);
    const client = await kit.passwordStep(who);
    expect(
      (await client.call('post', '/auth/code', { code: first.body.recoveryCodes[0] })).status,
    ).toBe(400);
    expect(
      (await client.call('post', '/auth/code', { code: second.body.recoveryCodes[0] })).status,
    ).toBe(200);
    expect(await kit.events(who.user.id)).toContain('recovery_codes_renewed');
  });
});

describe('sessions', () => {
  it('lists only live sessions of this person', async () => {
    const who = await kit.person();
    await anotherSession(who);
    const [ended, idle, expired] = await Promise.all([1, 2, 3].map(() => anotherSession(who)));
    await ended!.call('post', '/auth/sign-out');
    for (const [client, data] of [
      [idle!, { lastUsedAt: new Date(Date.now() - 61 * 60_000) }],
      [expired!, { expiresAt: new Date() }],
    ] as const) {
      const { id } = (await listed(client)).find((session) => session.current)!;
      await h.db.accounts.session.update({ where: { id }, data });
    }
    await kit.person();
    const sessions = await listed(who.client);
    expect(sessions.map((s) => [s.userAgent, s.current]).sort()).toEqual([
      ['Other browser', false],
      ['Test browser', true],
    ]);
  });

  it('ends the chosen ones, and never another person’s', async () => {
    const [who, stranger] = await Promise.all([kit.person(), kit.person()]);
    const [chosen, kept] = [await anotherSession(who), await anotherSession(who)];
    const idOf = async (client: Person['client']) =>
      (await listed(client)).find((session) => session.current)!.id;
    const ids = [await idOf(chosen), await idOf(stranger.client)];
    const res = await who.client.call('post', '/me/sessions/end', { password: who.password, ids });
    expect(res.status).toBe(204);
    expect(await Promise.all([who.client, chosen, kept, stranger.client].map(works))).toEqual([
      true,
      false,
      true,
      true,
    ]);
    expect(await kit.events(who.user.id)).toEqual(['sessions_ended']);
  });

  it('ends all others when none are named', async () => {
    const who = await kit.person();
    const others = [await anotherSession(who), await kit.passwordStep(who)];
    expect(
      (await who.client.call('post', '/me/sessions/end', { password: who.password })).status,
    ).toBe(204);
    expect(await Promise.all([who.client, ...others].map(works))).toEqual([true, false, false]);
  });

  it('signs out when the current one is named', async () => {
    const who = await kit.person();
    const old = who.client.cookie;
    const id = (await listed(who.client)).find((session) => session.current)!.id;
    expect(
      (await who.client.call('post', '/me/sessions/end', { password: who.password, ids: [id] }))
        .status,
    ).toBe(204);
    expect(who.client.cookie).toBe('');
    expect(await works(kit.withCookie(old))).toBe(false);
  });

  it('refuses fields it does not know', async () => {
    const who = await kit.person();
    const body = { password: who.password, userId: who.user.id };
    expect((await who.client.call('post', '/me/sessions/end', body)).status).toBe(400);
  });
});

it('keeps passwords, codes and emails out of the logs', () => kit.expectCleanLogs());
