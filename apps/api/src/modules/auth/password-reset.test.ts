import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { findSession } from '../../core/sessions';
import { accountKit, awayFromStepEdge } from './fixtures';
import { replaceSession } from './replace-session';
import { issueResetToken } from './reset';

const h = createHarness();
const kit = accountKit(h);
afterAll(() => h.close());

const ask = (email: string, client = h.newClient()) =>
  client.call('post', '/auth/password-reset', { email });
const choose = (token: string, password: string, client = h.newClient()) =>
  client.call('post', '/auth/password-reset/confirm', { token, password });
const tokenFor = async (userId: string) => {
  const token = await issueResetToken(h.db.accounts, userId);
  kit.remember(token);
  return token;
};
/** Work after the answer is not awaited by the request. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 300));

describe('asking for a reset link', () => {
  it('emails a link with the token after the #', async () => {
    const { user } = await kit.person();
    expect((await ask(user.email)).status).toBe(204);
    const { text } = await h.waitForMail(user.email);
    const token = text.match(/^http:\/\/localhost:3000\/reset#([\w-]{43})$/m)?.[1];
    expect(token).toBeDefined();
    kit.remember(token!);
    expect((await choose(token!, kit.newPassword())).status).toBe(204);
    expect(await kit.events(user.id)).toEqual(['password_reset', 'password_reset_requested']);
  });

  it('answers the same for unknown and suspended accounts, and emails nobody', async () => {
    const { user } = await kit.person();
    await h.db.accounts.user.update({ where: { id: user.id }, data: { status: 'suspended' } });
    for (const email of [user.email, `${randomUUID()}@halden.example`]) {
      kit.remember(email);
      const res = await ask(email);
      expect([res.status, res.text]).toEqual([204, '']);
      await settled();
      expect(h.outbox.filter((mail) => mail.to === email)).toEqual([]);
    }
  });

  it('sends one address at most 3 emails an hour per account, without saying so', async () => {
    const { user } = await kit.person();
    const client = h.newClient();
    const answers = await Promise.all(Array.from({ length: 6 }, () => ask(user.email, client)));
    expect(answers.map((res) => res.status)).toEqual([204, 204, 204, 204, 204, 204]);
    await h.waitForMail(user.email, 3);
    await settled();
    expect(h.outbox.filter((mail) => mail.to === user.email)).toHaveLength(3);
  });

  it('sends at most 10 emails an hour per account from all addresses together', async () => {
    const { user } = await kit.person();
    await Promise.all(Array.from({ length: 13 }, () => ask(user.email)));
    await h.waitForMail(user.email, 10);
    await settled();
    expect(h.outbox.filter((mail) => mail.to === user.email)).toHaveLength(10);
  });

  it('answers 429 after 20 requests from one address', async () => {
    const client = h.newClient();
    const answers = await Promise.all(
      Array.from({ length: 22 }, () => ask(`${randomUUID()}@halden.example`, client)),
    );
    expect(answers.filter((res) => res.status === 204)).toHaveLength(20);
    expect(answers.filter((res) => res.status === 429)).toHaveLength(2);
  });
});

describe('choosing a new password', () => {
  it('ends every session, signs nobody in and keeps the second factor', async () => {
    await awayFromStepEdge();
    const who = await kit.personWithApp();
    const halfway = await kit.passwordStep(who);
    const before = await h.db.accounts.totpCredential.findUnique({
      where: { userId: who.user.id },
    });
    const password = kit.newPassword();
    const res = await choose(await tokenFor(who.user.id), password);
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie']).toBeUndefined();
    for (const client of [who.client, halfway])
      expect((await client.call('get', '/me')).status).toBe(401);
    expect(
      await h.db.accounts.totpCredential.findUnique({ where: { userId: who.user.id } }),
    ).toEqual(before);

    expect((await kit.signIn(h.newClient(), who.user.email, who.password)).status).toBe(401);
    const client = h.newClient();
    expect((await kit.signIn(client, who.user.email, password)).body).toEqual({ stage: 'code' });
    expect((await client.call('post', '/auth/code', { code: kit.code(who.secret) })).status).toBe(
      200,
    );
    expect((await h.waitForMail(who.user.email)).subject).toContain('password was changed');
  });

  it('also ends a session that another request is creating at that moment', async () => {
    const who = await kit.person();
    const token = await tokenFor(who.user.id);
    const session = await findSession(h.db.accounts, who.client.cookie.split('=')[1]!);
    let reset: ReturnType<typeof choose> | undefined;
    const fresh = await h.db.accountsTransaction(async (tx) => {
      const created = await replaceSession(tx, session!, 'full', 'Racing browser');
      reset = choose(token, kit.newPassword());
      // Long enough for the reset to reach the lock while this is still unsaved.
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      return created;
    });
    expect((await reset!).status).toBe(204);
    const racing = kit.withCookie(`__Host-session=${fresh}`);
    expect((await racing.call('get', '/me')).status).toBe(401);
  });

  it('works once, also when requests race', async () => {
    const { user } = await kit.person();
    const token = await tokenFor(user.id);
    const passwords = [kit.newPassword(), kit.newPassword(), kit.newPassword()];
    const statuses = (await Promise.all(passwords.map((password) => choose(token, password)))).map(
      (r) => r.status,
    );
    expect([...statuses].sort()).toEqual([204, 400, 400]);
    const winner = passwords[statuses.indexOf(204)]!;
    expect((await kit.signIn(h.newClient(), user.email, winner)).status).toBe(200);
    expect((await choose(token, kit.newPassword())).body.error.code).toBe('LINK_NOT_VALID');
  });

  it('refuses a late, unknown or suspended link, and older ones after one was used', async () => {
    const [late, twice, suspended] = await Promise.all([kit.person(), kit.person(), kit.person()]);
    const tokens = [
      await tokenFor(late.user.id),
      await tokenFor(twice.user.id),
      await tokenFor(suspended.user.id),
    ];
    const [row] = await h.db.accounts.oneTimeToken.findMany({ where: { userId: late.user.id } });
    expect(row!.expiresAt.getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(row!.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(10 * 60_000);
    await h.db.accounts.oneTimeToken.update({
      where: { id: row!.id },
      data: { expiresAt: new Date() },
    });
    const newest = await tokenFor(twice.user.id);
    expect((await choose(newest, kit.newPassword())).status).toBe(204);
    await h.db.accounts.user.update({
      where: { id: suspended.user.id },
      data: { status: 'suspended' },
    });

    for (const token of [...tokens, 'a'.repeat(43)]) {
      const res = await choose(token, kit.newPassword());
      expect([res.status, res.body.error.code]).toEqual([400, 'LINK_NOT_VALID']);
    }
  });

  it('keeps the link working after a password is refused', async () => {
    const org = await h.createOrg();
    const { user } = await kit.person(org);
    const token = await tokenFor(user.id);
    for (const password of [
      'short',
      'password1234',
      `${user.email.split('@')[0]}!!!!`,
      `${org.name} 2026`,
    ]) {
      const res = await choose(token, password);
      expect([res.status, Object.keys(res.body.error.fields)], password).toEqual([
        400,
        ['password'],
      ]);
    }
    expect((await choose(token, kit.newPassword())).status).toBe(204);
  });

  it('refuses fields it does not know', async () => {
    const [mine, theirs] = await Promise.all([kit.person(), kit.person()]);
    const token = await tokenFor(mine.user.id);
    const body = { token, password: kit.newPassword(), userId: theirs.user.id };
    expect((await h.newClient().call('post', '/auth/password-reset/confirm', body)).status).toBe(
      400,
    );
    expect((await mine.client.call('get', '/me')).status).toBe(200);
  });

  it('answers 429 after 30 tries from one address', async () => {
    const client = h.newClient();
    const tries = await Promise.all(
      Array.from({ length: 32 }, () => choose('a'.repeat(43), 'a wrong password', client)),
    );
    expect(tries.filter((res) => res.status === 429)).toHaveLength(2);
  });
});

it('keeps tokens, passwords and emails out of the logs', () => kit.expectCleanLogs());
