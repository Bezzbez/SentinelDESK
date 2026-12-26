import { randomUUID } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { afterAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { accountKit } from './fixtures';
import { argon2Cost, isOldHash } from './passwords';

const h = createHarness();
const kit = accountKit(h);
afterAll(() => h.close());

const answer = (res: { status: number; body: { error?: object } }) => ({
  status: res.status,
  error: { ...res.body.error, requestId: '' },
});
const sessionsOf = (userId: string) =>
  h.db.accounts.session.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });

describe('sign-in', () => {
  it('leads to setup without an app and to the code step with one', async () => {
    const [plain, withApp] = await Promise.all([kit.person(), kit.personWithApp()]);
    expect((await kit.signIn(h.newClient(), plain.user.email, plain.password)).body).toEqual({
      stage: 'setup',
    });
    expect((await kit.signIn(h.newClient(), withApp.user.email, withApp.password)).body).toEqual({
      stage: 'code',
    });
  });

  it('renews a password hash from before the cost was raised, but only for the right password', async () => {
    const who = await kit.person();
    const cheap = await hash(who.password, { ...argon2Cost, memoryCost: 8 * 1024 });
    const where = { id: who.user.id };
    await h.db.accounts.user.update({ where, data: { passwordHash: cheap } });
    const stored = async () =>
      (await h.db.accounts.user.findUniqueOrThrow({ where })).passwordHash!;

    expect((await kit.signIn(h.newClient(), who.user.email, 'not the password')).status).toBe(401);
    expect(await stored()).toBe(cheap);
    expect((await kit.signIn(h.newClient(), who.user.email, who.password)).status).toBe(200);
    const renewed = await stored();
    expect([isOldHash(cheap), isOldHash(renewed)]).toEqual([true, false]);
    // From now on it stays as it is.
    expect((await kit.signIn(h.newClient(), who.user.email, who.password)).status).toBe(200);
    expect(await stored()).toBe(renewed);
  });

  it('is not finished by the password alone', async () => {
    const org = await h.createOrg();
    const client = await kit.passwordStep(await kit.personWithApp(org, 'admin'));
    for (const path of [`/orgs/${org.slug}`, '/me/sessions']) {
      const res = await client.call('get', path);
      expect([res.status, res.body.error.code]).toEqual([401, 'FINISH_SIGN_IN']);
    }
    expect((await client.call('patch', '/me', { name: 'New' })).status).toBe(401);
    expect((await client.call('get', '/me')).body).toMatchObject({
      stage: 'code',
      organizations: [],
    });
  });

  it('records the accepted password, but no sign-in yet', async () => {
    const who = await kit.personWithApp();
    await kit.passwordStep(who);
    expect(await kit.events(who.user.id)).toEqual(['password_accepted']);
  });

  it('gives an unfinished session 10 minutes and stores only the hash of its token', async () => {
    const who = await kit.personWithApp();
    const client = await kit.passwordStep(who);
    const [newest] = await sessionsOf(who.user.id);
    expect(newest!.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(10 * 60_000);
    const token = client.cookie.split('=')[1]!;
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(Buffer.from(newest!.tokenHash).toString('base64url')).not.toBe(token);
  });

  it('sets a cookie that scripts and other sites cannot use', async () => {
    const who = await kit.person();
    const res = await kit.signIn(h.newClient(), who.user.email, who.password);
    expect(res.headers['set-cookie']).toHaveLength(1);
    expect(res.headers['set-cookie']![0]).toMatch(
      /^__Host-session=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400$/,
    );
  });

  it('ignores the case of the email but not of the password', async () => {
    const who = await kit.person();
    expect(
      (await kit.signIn(h.newClient(), ` ${who.user.email.toUpperCase()} `, who.password)).status,
    ).toBe(200);
    expect(
      (await kit.signIn(h.newClient(), who.user.email, who.password.toUpperCase())).status,
    ).toBe(401);
    expect((await kit.signIn(h.newClient(), who.user.email, `${who.password} `)).status).toBe(401);
  });

  it('answers the same for an unknown email, a wrong password, no password and a suspended account', async () => {
    const [known, suspended, noPassword] = await Promise.all([
      kit.person(),
      kit.person(),
      h.createPerson(),
    ]);
    await h.db.accounts.user.update({
      where: { id: suspended.user.id },
      data: { status: 'suspended' },
    });
    const attempts = await Promise.all([
      kit.signIn(h.newClient(), `${randomUUID()}@halden.example`, known.password),
      kit.signIn(h.newClient(), known.user.email, kit.newPassword()),
      kit.signIn(h.newClient(), noPassword.user.email, kit.newPassword()),
      kit.signIn(h.newClient(), suspended.user.email, suspended.password),
    ]);
    const answers = attempts.map(answer);
    expect(answers[0]).toMatchObject({ status: 401, error: { code: 'WRONG_SIGN_IN' } });
    for (const other of answers) expect(other).toEqual(answers[0]);
    for (const res of attempts) expect(res.headers['set-cookie']).toBeUndefined();
    expect(await kit.events(suspended.user.id)).toEqual(['sign_in_failed']);
  });

  it('ends the session the browser already had, even another person’s', async () => {
    const [first, second] = await Promise.all([kit.person(), kit.person()]);
    const { client } = first;
    const old = client.cookie;
    await kit.signIn(client, second.user.email, second.password);
    expect((await kit.withCookie(old).call('get', '/me')).status).toBe(401);
    expect((await client.call('get', '/me')).body.user.email).toBe(second.user.email);
  });

  it('keeps the old session when the password is wrong', async () => {
    const who = await kit.person();
    expect((await kit.signIn(who.client, who.user.email, kit.newPassword())).status).toBe(401);
    expect((await who.client.call('get', '/me')).status).toBe(200);
  });

  it('refuses fields it does not know', async () => {
    const who = await kit.person();
    const body = { email: who.user.email, password: who.password };
    for (const extra of [{ stage: 'full' }, { userId: who.user.id }, { isPlatformAdmin: true }]) {
      const res = await h.newClient().call('post', '/auth/sign-in', { ...body, ...extra });
      expect(res.status).toBe(400);
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });
});

describe('sign-in limits', () => {
  it('answers 429 to the sixth wrong password, and to the right one after that', async () => {
    const who = await kit.person();
    const client = h.newClient();
    for (let i = 0; i < 5; i++)
      expect((await kit.signIn(client, who.user.email, kit.newPassword())).status).toBe(401);
    expect((await kit.signIn(client, who.user.email, kit.newPassword())).status).toBe(429);
    expect((await kit.signIn(client, who.user.email, who.password)).status).toBe(429);
    expect(
      (await kit.events(who.user.id)).filter((kind) => kind === 'sign_in_limited'),
    ).toHaveLength(2);
    // A stranger elsewhere cannot lock the person out.
    expect((await kit.signIn(h.newClient(), who.user.email, who.password)).status).toBe(200);
  });

  it('lets no more than 5 of 20 parallel guesses through', async () => {
    const who = await kit.person();
    const client = h.newClient();
    const guesses = await Promise.all(
      Array.from({ length: 20 }, () => kit.signIn(client, who.user.email, kit.newPassword())),
    );
    const count = (status: number) => guesses.filter((res) => res.status === status).length;
    expect([count(401), count(429)]).toEqual([5, 15]);
  });

  it('limits an unknown email and a suspended account in the same way', async () => {
    const [known, suspended] = await Promise.all([kit.person(), kit.person()]);
    await h.db.accounts.user.update({
      where: { id: suspended.user.id },
      data: { status: 'suspended' },
    });
    const run = async (email: string, password: () => string) => {
      const client = h.newClient();
      const answers = [];
      for (let i = 0; i < 7; i++) answers.push(answer(await kit.signIn(client, email, password())));
      return answers;
    };
    const wrong = await run(known.user.email, kit.newPassword);
    expect(wrong.map((a) => a.status)).toEqual([401, 401, 401, 401, 401, 429, 429]);
    expect(await run(`${randomUUID()}@halden.example`, kit.newPassword)).toEqual(wrong);
    expect(await run(suspended.user.email, () => suspended.password)).toEqual(wrong);
  });

  it('counts only failures', async () => {
    const who = await kit.person();
    const client = h.newClient();
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 4; i++)
        expect((await kit.signIn(client, who.user.email, kit.newPassword())).status).toBe(401);
      expect((await kit.signIn(client, who.user.email, who.password)).status).toBe(200);
    }
  });

  it('allows 50 attempts from one address, whatever the emails', async () => {
    const client = h.newClient();
    const attempts = await Promise.all(
      Array.from({ length: 53 }, () =>
        kit.signIn(client, `${randomUUID()}@halden.example`, 'a wrong password'),
      ),
    );
    expect(attempts.filter((res) => res.status === 401)).toHaveLength(50);
    expect(attempts.filter((res) => res.status === 429)).toHaveLength(3);
  });
});

describe('a session', () => {
  it('ends at sign-out', async () => {
    const { client, user } = await kit.person();
    const old = client.cookie;
    const res = await client.call('post', '/auth/sign-out');
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie']![0]).toContain('Max-Age=0');
    expect(client.cookie).toBe('');
    expect((await kit.withCookie(old).call('get', '/me')).status).toBe(401);
    expect(await kit.events(user.id)).toEqual(['signed_out']);
  });

  it('can be left halfway through signing in', async () => {
    const client = await kit.passwordStep(await kit.personWithApp());
    const old = client.cookie;
    expect((await client.call('post', '/auth/sign-out')).status).toBe(204);
    expect((await kit.withCookie(old).call('get', '/me')).status).toBe(401);
  });

  it('ends after an hour without use, or when its total time is over', async () => {
    const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);
    for (const [data, status] of [
      [{ lastUsedAt: minutesAgo(59) }, 200],
      [{ lastUsedAt: minutesAgo(61) }, 401],
      [{ expiresAt: minutesAgo(0) }, 401],
    ] as const) {
      const { client, user } = await kit.person();
      const [session] = await sessionsOf(user.id);
      expect(session!.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(24 * 60 * 60_000);
      await h.db.accounts.session.update({ where: { id: session!.id }, data });
      expect((await client.call('get', '/me')).status).toBe(status);
    }
  });

  it('ends when the account is suspended, and stays ended', async () => {
    const { client, user } = await kit.person();
    await h.db.accounts.user.update({ where: { id: user.id }, data: { status: 'suspended' } });
    expect((await client.call('get', '/me')).status).toBe(401);
    await h.db.accounts.user.update({ where: { id: user.id }, data: { status: 'active' } });
    expect((await client.call('get', '/me')).status).toBe(401);
  });
});

it('keeps passwords and emails out of the logs', () => kit.expectCleanLogs());
