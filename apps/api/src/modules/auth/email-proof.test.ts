import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type Client, createHarness } from '../../../test/harness';
import { newToken } from '../../core/crypto';
import { accountKit, awayFromStepEdge } from './fixtures';
import { issueResetToken } from './reset';

const h = createHarness();
const kit = accountKit(h);
beforeEach(awayFromStepEdge, 10_000);
afterAll(() => h.close());

const refusal = (res: { status: number; body: { error?: { code: string } } }) => [
  res.status,
  res.body.error?.code,
];
const start = (client: Client) => client.call('post', '/auth/setup');
const ask = (client: Client) => client.call('post', '/auth/setup/email');
const open = (token: string, client = h.newClient()) =>
  client.call('post', '/auth/setup/email/confirm', { token });
const linkIn = (text: string) => text.match(/^http:\/\/localhost:3000\/confirm#([\w-]{43})$/m)?.[1];

/** Someone at the setup step, and the link that was sent to their address. */
const withLink = async (count = 1) => {
  const who = await kit.person();
  const client = await kit.passwordStep(who);
  expect((await ask(client)).status).toBe(204);
  const token = linkIn((await h.waitForMail(who.user.email, count)).text)!;
  kit.remember(token);
  return { ...who, client, token };
};
const reset = async (who: { user: { id: string } }, client: Client) => {
  const token = await issueResetToken(h.db.accounts, who.user.id);
  const password = kit.newPassword();
  kit.remember(token);
  const res = await client.call('post', '/auth/password-reset/confirm', { token, password });
  expect(res.status).toBe(204);
  return password;
};
const finish = async (client: Client) => {
  const { secret } = (await start(client)).body as { secret: string };
  kit.remember(secret);
  return client.call('post', '/auth/setup/confirm', { code: kit.code(secret) });
};

describe('someone who has only the password of an account without an app', () => {
  it('cannot add their own app', async () => {
    const who = await kit.person();
    const client = await kit.passwordStep(who);
    expect(refusal(await start(client))).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
    expect(await h.db.accounts.totpCredential.count({ where: { userId: who.user.id } })).toBe(0);
  });

  it('cannot confirm the app that the owner is adding', async () => {
    const owner = await withLink();
    const other = await kit.passwordStep(owner);
    await open(owner.token, owner.client);
    const { secret } = (await start(owner.client)).body as { secret: string };
    kit.remember(secret);
    const res = await other.call('post', '/auth/setup/confirm', { code: kit.code(secret) });
    expect(refusal(res)).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
  });

  it('gains nothing when the owner opens the link', async () => {
    const { client: other, token } = await withLink();
    const owner = h.newClient();
    expect((await open(token, owner)).body).toEqual({ signedIn: false });
    expect(refusal(await start(other))).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
  });
});

describe('the link to the email address', () => {
  it('lets the browser that opened it add the app', async () => {
    const { client, token, user } = await withLink();
    expect((await open(token, client)).body).toEqual({ signedIn: true });
    expect((await finish(client)).status).toBe(200);
    expect(await kit.events(user.id)).toEqual([
      'email_confirmed',
      'factor_added',
      'password_accepted',
      'setup_link_requested',
      'sign_in',
    ]);
  });

  it('also works in a browser that signs in afterwards, once', async () => {
    const who = await withLink();
    const phone = h.newClient();
    const res = await open(who.token, phone);
    expect(res.body).toEqual({ signedIn: false });
    expect(res.headers['set-cookie']).toEqual([
      expect.stringMatching(
        /^__Host-email-proof=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/,
      ),
    ]);
    const proof = phone.others.get('__Host-email-proof')!;
    kit.remember(proof);
    await kit.signIn(phone, who.user.email, who.password);
    expect(phone.others.size).toBe(0);
    expect((await start(phone)).status).toBe(200);

    const copied = h.newClient();
    copied.others.set('__Host-email-proof', proof);
    await kit.signIn(copied, who.user.email, who.password);
    expect(refusal(await start(copied))).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
  });

  it('works once, also when requests race, and for 10 minutes', async () => {
    const { client, token, user } = await withLink();
    const all = await Promise.all([1, 2, 3].map(() => open(token)));
    expect(all.map((res) => res.status).sort()).toEqual([200, 400, 400]);
    expect(refusal(await open(token, client))).toEqual([400, 'LINK_NOT_VALID']);

    await ask(client);
    const late = linkIn((await h.waitForMail(user.email, 2)).text)!;
    kit.remember(late);
    const row = await h.db.accounts.oneTimeToken.findFirstOrThrow({
      where: { userId: user.id, usedAt: null, purpose: 'first_app' },
    });
    const left = row.expiresAt.getTime() - Date.now();
    expect(left).toBeGreaterThan(9 * 60_000);
    expect(left).toBeLessThanOrEqual(10 * 60_000);
    expect(Buffer.from(row.tokenHash).toString('base64url')).not.toBe(late);
    await h.db.accounts.oneTimeToken.update({
      where: { id: row.id },
      data: { expiresAt: new Date() },
    });
    expect(refusal(await open(late, client))).toEqual([400, 'LINK_NOT_VALID']);
  });

  it('belongs to one account', async () => {
    const [mine, theirs] = [await withLink(), await withLink()];
    // Opened in my browser it proves their address, which is of no use to my session.
    expect((await open(theirs.token, mine.client)).body).toEqual({ signedIn: false });
    expect(refusal(await start(mine.client))).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
    await kit.signIn(mine.client, mine.user.email, mine.password);
    expect(refusal(await start(mine.client))).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
  });

  it('is not a password reset link, and the other way around', async () => {
    const { token, user, client } = await withLink();
    const res = await h
      .newClient()
      .call('post', '/auth/password-reset/confirm', { token, password: kit.newPassword() });
    expect(refusal(res)).toEqual([400, 'LINK_NOT_VALID']);
    const other = await issueResetToken(h.db.accounts, user.id);
    kit.remember(other);
    expect(refusal(await open(other, client))).toEqual([400, 'LINK_NOT_VALID']);
    // Nor is what the browser keeps a link.
    const phone = h.newClient();
    await open(token, phone);
    const proof = phone.others.get('__Host-email-proof')!;
    kit.remember(proof);
    expect(refusal(await open(proof, client))).toEqual([400, 'LINK_NOT_VALID']);
  });

  it('stops working after a new password, a suspension or a finished setup', async () => {
    const [changed, suspended, done] = [await withLink(), await withLink(), await withLink()];
    await reset(changed, h.newClient());
    await h.db.accounts.user.update({
      where: { id: suspended.user.id },
      data: { status: 'suspended' },
    });
    await kit.addApp(done.user.id);
    for (const { token } of [changed, suspended, done, { token: newToken() }])
      expect(refusal(await open(token))).toEqual([400, 'LINK_NOT_VALID']);
  });

  it('is sent only from the setup step', async () => {
    const who = await kit.personWithApp();
    expect((await ask(h.newClient())).status).toBe(401);
    for (const client of [who.client, await kit.passwordStep(who)])
      expect(refusal(await ask(client))).toEqual([409, 'ALREADY_SET_UP']);
  });

  it('is sent 3 times an hour to one address, and 10 times from everywhere', async () => {
    const { client, ...who } = await withLink();
    const more = await Promise.all([1, 2, 3].map(() => ask(client)));
    expect(more.map((res) => res.status).sort()).toEqual([204, 204, 429]);
    const others = await Promise.all(Array.from({ length: 9 }, () => kit.passwordStep(who)));
    const answers = await Promise.all(others.map(ask));
    expect(answers.filter((res) => res.status === 204)).toHaveLength(7);
  });

  it('answers 429 after 30 tries from one address', async () => {
    const client = h.newClient();
    const tries = await Promise.all(Array.from({ length: 32 }, () => open(newToken(), client)));
    expect(tries.filter((res) => res.status === 429)).toHaveLength(2);
  });
});

describe('someone who just proved it another way', () => {
  it('needs no second link after a password reset in the same browser', async () => {
    const who = await kit.person();
    const [client, elsewhere] = [h.newClient(), h.newClient()];
    const password = await reset(who, client);
    kit.remember(client.others.get('__Host-email-proof')!);
    await kit.signIn(client, who.user.email, password);
    await kit.signIn(elsewhere, who.user.email, password);
    expect((await start(client)).status).toBe(200);
    expect(refusal(await start(elsewhere))).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
  });

  it('needs one again when they waited too long', async () => {
    const who = await kit.person();
    const client = h.newClient();
    const password = await reset(who, client);
    kit.remember(client.others.get('__Host-email-proof')!);
    await h.db.accounts.oneTimeToken.updateMany({
      where: { userId: who.user.id, purpose: 'email_proof' },
      data: { expiresAt: new Date() },
    });
    await kit.signIn(client, who.user.email, password);
    expect(refusal(await start(client))).toEqual([403, 'CONFIRM_EMAIL_FIRST']);
  });

  it('gets nothing from a reset when an app is already there', async () => {
    const who = await kit.personWithApp();
    const client = h.newClient();
    const password = await reset(who, client);
    expect(client.others.size).toBe(0);
    await kit.signIn(client, who.user.email, password);
    expect(refusal(await start(client))).toEqual([409, 'ALREADY_SET_UP']);
  });
});

it('keeps links, proofs and emails out of the logs', () => kit.expectCleanLogs());
