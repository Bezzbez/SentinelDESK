import { afterAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { startSession } from '../../core/sessions';
import { accountKit, awayFromStepEdge } from '../auth/fixtures';
import { issueResetToken } from '../auth/reset';

const h = createHarness();
const kit = accountKit(h);
afterAll(() => h.close());

type Person = Awaited<ReturnType<typeof kit.personWithApp>>;
const works = async (client: Person['client']) => (await client.call('get', '/me')).status === 200;
const elsewhere = async ({ user }: Person) =>
  kit.withCookie(`__Host-session=${await startSession(h.db.accounts, user.id, 'full', 'Other')}`);
const mailsTo = (address: string) => h.outbox.filter(({ to }) => to === address);
const fresh = () => `new-${crypto.randomUUID().slice(0, 8)}@halden.example`;

describe('changing the email address', () => {
  /** Every code works once, so the counter is put back between requests. */
  const ask = async (who: Person, email: string, password = who.password, code?: string) => {
    kit.remember(email);
    await h.db.accounts.totpCredential.update({
      where: { userId: who.user.id },
      data: { lastUsedStep: 0 },
    });
    return who.client.call('post', '/me/email', {
      email,
      password,
      code: code ?? kit.code(who.secret),
    });
  };
  const linkTo = async (email: string) => {
    await expect.poll(() => mailsTo(email).length).toBeGreaterThan(0);
    const token = /new-email#([\w-]{43})/.exec(mailsTo(email).at(-1)!.text)![1]!;
    kit.remember(token);
    return token;
  };
  const open = (client: Person['client'], token: string) =>
    client.call('post', '/me/email/confirm', { token });

  it('tells the other active admins of every organization, and nobody else', async () => {
    const [org, second, ended] = [await h.createOrg(), await h.createOrg(), await h.createOrg()];
    const who = await kit.personWithApp(org, 'admin');
    const join = (to: typeof org, status: 'active' | 'suspended' = 'active') =>
      h.db.forOrganization(to.id, (t) =>
        t.membership.create({
          data: { organizationId: to.id, userId: who.user.id, role: 'member', status },
        }),
      );
    await join(second);
    await join(ended, 'suspended');
    const admins = [await kit.person(org, 'admin'), await kit.person(second, 'admin')];
    const others = [
      await kit.person(org, 'manager'),
      await kit.person(org, 'member'),
      await kit.person(ended, 'admin'),
      await kit.person(await h.createOrg(), 'admin'),
    ];

    const email = fresh();
    await ask(who, email);
    expect((await open(who.client, await linkTo(email))).status).toBe(200);
    for (const [admin, about] of [
      [admins[0]!, org],
      [admins[1]!, second],
    ] as const) {
      await expect.poll(() => mailsTo(admin.user.email).length).toBe(1);
      const { text } = mailsTo(admin.user.email)[0]!;
      for (const part of [who.user.name, who.user.email, email, `/o/${about.slug}/people`])
        expect(text).toContain(part);
    }
    for (const { user } of others) expect(mailsTo(user.email)).toEqual([]);
    expect(mailsTo(email)).toHaveLength(1);
  });

  it('needs the password, a code, and the link sent to the new address', async () => {
    const who = await kit.personWithApp();
    const email = fresh();
    const wrong = await ask(who, email, 'not my password');
    expect([wrong.status, wrong.body.error.code]).toEqual([400, 'WRONG_PASSWORD']);
    const noCode = await ask(who, email, who.password, '000000');
    expect([noCode.status, noCode.body.error.code]).toEqual([400, 'WRONG_CODE']);
    expect((await ask(who, email)).status).toBe(204);
    expect((await who.client.call('get', '/me')).body.user.email).toBe(who.user.email);

    const other = await elsewhere(who);
    const reset = await issueResetToken(h.db.accounts, who.user.id);
    const token = await linkTo(email);
    const old = who.client.cookie;
    const changed = await open(who.client, token);
    expect(changed.status).toBe(200);
    expect(changed.body.user.email).toBe(email);
    expect(who.client.cookie).not.toBe(old);
    expect([await works(who.client), await works(other)]).toEqual([true, false]);

    // Links in the old mailbox are dead, and it is told what happened.
    const used = await h.newClient().call('post', '/auth/password-reset/confirm', {
      token: reset,
      password: kit.newPassword(),
    });
    expect(used.status).toBe(400);
    await expect.poll(() => mailsTo(who.user.email).length).toBe(1);
    expect(mailsTo(who.user.email)[0]!.text).not.toContain(email);
    expect((await open(who.client, token)).status).toBe(400);
    expect((await kit.signIn(h.newClient(), email, who.password)).status).toBe(200);
    expect((await kit.signIn(h.newClient(), who.user.email, who.password)).status).toBe(401);
    expect(await kit.events(who.user.id)).toEqual(
      expect.arrayContaining(['email_change_requested', 'email_changed', 'password_check_failed']),
    );
  });

  it("works only for the person who asked, and never moves somebody else's account", async () => {
    const [who, other] = [await kit.personWithApp(), await kit.personWithApp()];
    const email = fresh();
    await ask(who, email);
    const token = await linkTo(email);
    expect((await open(other.client, token)).status).toBe(400);
    expect((await open(h.newClient(), token)).status).toBe(401);
    expect((await open(await kit.passwordStep(who), token)).status).toBe(401);
    expect((await open(who.client, token)).status).toBe(200);
    expect((await other.client.call('get', '/me')).body.user.email).toBe(other.user.email);
  });

  it('does not tell that an address is taken, also when that happens meanwhile', async () => {
    const [who, other] = [await kit.personWithApp(), await kit.personWithApp()];
    const answer = await ask(who, other.user.email);
    expect([answer.status, answer.body]).toEqual([204, {}]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(mailsTo(other.user.email)).toEqual([]);

    const email = fresh();
    await ask(who, email);
    const token = await linkTo(email);
    await h.db.accounts.user.create({ data: { name: 'First', email } });
    const late = await open(who.client, token);
    expect([late.status, late.body.error.code]).toEqual([409, 'EMAIL_NOT_AVAILABLE']);
    expect((await who.client.call('get', '/me')).body.user.email).toBe(who.user.email);
  });

  it('stops after five addresses in an hour', async () => {
    const who = await kit.personWithApp();
    const answers = [];
    for (let n = 0; n < 6; n++) answers.push((await ask(who, fresh())).status);
    expect(answers).toEqual([204, 204, 204, 204, 204, 429]);
  });
});

describe('changing the authenticator app', () => {
  const start = (who: Person, code: string, password = who.password) =>
    who.client.call('post', '/me/authenticator', { password, code });
  const confirm = (client: Person['client'], code: string) =>
    client.call('post', '/me/authenticator/confirm', { code });
  const signedInWith = async (who: Person, code: string) =>
    (await (await kit.passwordStep(who)).call('post', '/auth/code', { code })).status;

  it('needs the password and a code, and the old app works until it is finished', async () => {
    await awayFromStepEdge();
    const who = await kit.personWithApp();
    expect((await start(who, kit.code(who.secret), 'not my password')).status).toBe(400);
    const wrong = await start(who, '000000');
    expect([wrong.status, wrong.body.error.code]).toEqual([400, 'WRONG_CODE']);
    // None of these used up the code.
    const next = await start(who, kit.code(who.secret, -1));
    expect(next.status).toBe(200);
    kit.remember(next.body.secret);
    expect(await signedInWith(who, kit.code(who.secret))).toBe(200);
    expect((await confirm(who.client, '000000')).status).toBe(400);

    const other = await elsewhere(who);
    const old = who.client.cookie;
    const done = await confirm(who.client, kit.code(next.body.secret));
    expect(done.status).toBe(200);
    expect(done.body.recoveryCodes).toHaveLength(10);
    kit.remember(...done.body.recoveryCodes);
    expect(who.client.cookie).not.toBe(old);
    expect([await works(who.client), await works(other)]).toEqual([true, false]);

    expect(await signedInWith(who, kit.code(who.secret, 1))).toBe(400);
    expect(await signedInWith(who, kit.code(next.body.secret, 1))).toBe(200);
    await expect.poll(() => mailsTo(who.user.email).length).toBe(1);
    expect(mailsTo(who.user.email)[0]!.subject).toContain('new authenticator app');
    expect(await kit.events(who.user.id)).toContain('factor_changed');
  });

  it('takes a recovery code from someone whose phone is gone', async () => {
    const who = await kit.personWithApp();
    const { recoveryCodes } = (
      await who.client.call('post', '/me/recovery-codes', {
        password: who.password,
        code: kit.code(who.secret),
      })
    ).body as { recoveryCodes: string[] };
    kit.remember(...recoveryCodes);
    const next = await start(who, recoveryCodes[0]!);
    expect(next.status).toBe(200);
    expect((await start(who, recoveryCodes[0]!)).status).toBe(400);
    expect((await confirm(who.client, kit.code(next.body.secret))).status).toBe(200);
    expect((await start(who, recoveryCodes[1]!)).status, 'old codes are gone').toBe(400);
  });

  it('cannot be finished without starting, or after ten minutes', async () => {
    const who = await kit.personWithApp();
    expect((await confirm(who.client, '123456')).body.error.code).toBe('START_AGAIN');
    const next = await start(who, kit.code(who.secret));
    await h.db.accounts.totpCredential.update({
      where: { userId: who.user.id },
      data: { nextUntil: new Date(Date.now() - 1) },
    });
    const late = await confirm(who.client, kit.code(next.body.secret));
    expect([late.status, late.body.error.code]).toEqual([409, 'START_AGAIN']);
  });

  it('stops guessing', async () => {
    const who = await kit.personWithApp();
    const answers = [];
    for (let n = 0; n < 6; n++) answers.push((await start(who, '000000')).status);
    expect(answers).toEqual([400, 400, 400, 400, 400, 429]);
  });
});

it('keeps passwords, codes, links and addresses out of the logs', () => {
  expect(h.logs.join('\n')).toContain('/me/authenticator');
  kit.expectCleanLogs();
});
