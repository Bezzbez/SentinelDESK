import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { accountKit, awayFromStepEdge } from './fixtures';

const h = createHarness();
const kit = accountKit(h);
beforeEach(awayFromStepEdge, 10_000);
afterAll(() => h.close());

const setUp = async () => {
  const who = await kit.person();
  const client = await kit.passwordStep(who);
  const { secret, uri } = (await client.call('post', '/auth/setup')).body as {
    secret: string;
    uri: string;
  };
  kit.remember(secret);
  return { ...who, client, secret, uri };
};
const enter = (client: Awaited<ReturnType<typeof kit.passwordStep>>, code: string) =>
  client.call('post', '/auth/code', { code });
const appRow = (userId: string) =>
  h.db.accounts.totpCredential.findUniqueOrThrow({ where: { userId } });

describe('adding an authenticator app', () => {
  it('gives a standard secret, stored sealed', async () => {
    const { secret, uri, user } = await setUp();
    const url = new URL(uri);
    expect(url.protocol + url.host).toBe('otpauth:totp');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      issuer: 'SentinelDesk',
      secret,
      algorithm: 'SHA1',
      digits: '6',
      period: '30',
    });
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    const row = await appRow(user.id);
    expect(row.confirmedAt).toBeNull();
    expect(Buffer.from(row.secret).toString('latin1')).not.toContain(secret);
  });

  it('finishes signing in, shows 10 recovery codes and issues a new session', async () => {
    const { client, secret, user } = await setUp();
    const old = client.cookie;
    const res = await client.call('post', '/auth/setup/confirm', { code: kit.code(secret) });
    expect(res.status).toBe(200);
    kit.remember(...res.body.recoveryCodes);
    expect(new Set(res.body.recoveryCodes).size).toBe(10);
    for (const code of res.body.recoveryCodes)
      expect(code).toMatch(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
    expect(client.cookie).not.toBe(old);
    expect((await client.call('get', '/me')).body.stage).toBe('full');
    expect((await kit.withCookie(old).call('get', '/me')).status).toBe(401);
    expect(await kit.events(user.id)).toEqual(['factor_added', 'password_accepted', 'sign_in']);
  });

  it('does not accept the code used for setup a second time', async () => {
    const who = await setUp();
    const code = kit.code(who.secret);
    expect((await who.client.call('post', '/auth/setup/confirm', { code })).status).toBe(200);
    expect((await enter(await kit.passwordStep(who), code)).status).toBe(400);
  });

  it('starts over with a new secret until it is confirmed', async () => {
    const { client, secret } = await setUp();
    const second = (await client.call('post', '/auth/setup')).body.secret as string;
    kit.remember(second);
    expect(second).not.toBe(secret);
    expect(
      (await client.call('post', '/auth/setup/confirm', { code: kit.code(secret) })).status,
    ).toBe(400);
    expect(
      (await client.call('post', '/auth/setup/confirm', { code: kit.code(second) })).status,
    ).toBe(200);
  });

  it('needs the secret first', async () => {
    const client = await kit.passwordStep(await kit.person());
    expect((await client.call('post', '/auth/setup/confirm', { code: '123456' })).status).toBe(409);
  });

  it('starts only from a session that is at setup', async () => {
    const { client, user } = await kit.person();
    const res = await client.call('post', '/auth/setup');
    expect([res.status, res.body.error?.code]).toEqual([409, 'ALREADY_SET_UP']);
    expect(await h.db.accounts.totpCredential.count({ where: { userId: user.id } })).toBe(0);
  });

  it('never replaces a confirmed app, from any stage', async () => {
    const who = await kit.person();
    const waiting = await kit.passwordStep(who);
    const secret = await kit.addApp(who.user.id);
    const before = await appRow(who.user.id);
    const atCode = await kit.passwordStep({ ...who });
    for (const client of [waiting, atCode, who.client]) {
      expect((await client.call('post', '/auth/setup')).status).toBe(409);
      expect(
        (await client.call('post', '/auth/setup/confirm', { code: kit.code(secret) })).status,
      ).toBe(409);
    }
    expect(await appRow(who.user.id)).toEqual(before);
  });

  it('is confirmed once when two requests race', async () => {
    const { client, secret, user } = await setUp();
    const { cookie } = client;
    const code = kit.code(secret);
    const both = await Promise.all(
      [1, 2].map(() => kit.withCookie(cookie).call('post', '/auth/setup/confirm', { code })),
    );
    expect(both.filter((res) => res.status === 200)).toHaveLength(1);
    expect(await h.db.accounts.recoveryCode.count({ where: { userId: user.id } })).toBe(10);
  });

  it('allows 5 wrong codes', async () => {
    const { client, secret } = await setUp();
    const wrong = kit.code(secret, 1000);
    for (let i = 0; i < 5; i++)
      expect((await client.call('post', '/auth/setup/confirm', { code: wrong })).status).toBe(400);
    expect(
      (await client.call('post', '/auth/setup/confirm', { code: kit.code(secret) })).status,
    ).toBe(429);
  });
});

describe('entering a code', () => {
  it('finishes signing in with a new session', async () => {
    const who = await kit.personWithApp();
    const client = await kit.passwordStep(who);
    const old = client.cookie;
    const res = await enter(client, kit.code(who.secret));
    expect([res.status, res.body]).toEqual([200, { stage: 'full' }]);
    expect(client.cookie).not.toBe(old);
    expect((await client.call('get', '/me')).body.stage).toBe('full');
    expect((await kit.withCookie(old).call('get', '/me')).status).toBe(401);
    expect(await kit.events(who.user.id)).toEqual(['password_accepted', 'sign_in']);
  });

  it('allows one step of clock drift and no more', async () => {
    for (const [steps, status] of [
      [-2, 400],
      [-1, 200],
      [1, 200],
      [2, 400],
    ] as const) {
      const who = await kit.personWithApp();
      expect(
        (await enter(await kit.passwordStep(who), kit.code(who.secret, steps))).status,
        `${steps}`,
      ).toBe(status);
    }
  });

  it('accepts each code once, and no older one afterwards', async () => {
    const who = await kit.personWithApp();
    expect((await enter(await kit.passwordStep(who), kit.code(who.secret))).status).toBe(200);
    const again = await kit.passwordStep(who);
    expect((await enter(again, kit.code(who.secret))).status).toBe(400);
    expect((await enter(again, kit.code(who.secret, -1))).status).toBe(400);
    expect((await enter(again, kit.code(who.secret, 1))).status).toBe(200);
  });

  it('accepts one of several parallel requests with the same code', async () => {
    const who = await kit.personWithApp();
    const clients = await Promise.all(Array.from({ length: 4 }, () => kit.passwordStep(who)));
    const code = kit.code(who.secret);
    const statuses = (await Promise.all(clients.map((client) => enter(client, code)))).map(
      (res) => res.status,
    );
    expect(statuses.sort()).toEqual([200, 400, 400, 400]);
  });

  it('allows 5 wrong codes per person, across sessions and addresses', async () => {
    const who = await kit.personWithApp();
    const clients = await Promise.all(Array.from({ length: 8 }, () => kit.passwordStep(who)));
    const wrong = kit.code(who.secret, 1000);
    const statuses = (await Promise.all(clients.map((client) => enter(client, wrong)))).map(
      (res) => res.status,
    );
    expect(statuses.sort()).toEqual([400, 400, 400, 400, 400, 429, 429, 429]);
    expect((await enter(clients[0]!, kit.code(who.secret))).status).toBe(429);
    expect((await kit.events(who.user.id)).filter((kind) => kind === 'code_failed')).toHaveLength(
      5,
    );
  });

  it('says so when no code is needed', async () => {
    const who = await kit.person();
    for (const client of [who.client, await kit.passwordStep(who)])
      expect((await enter(client, '123456')).status).toBe(409);
  });

  it('refuses fields it does not know', async () => {
    const who = await kit.personWithApp();
    const client = await kit.passwordStep(who);
    const res = await client.call('post', '/auth/code', {
      code: kit.code(who.secret),
      stage: 'full',
    });
    expect(res.status).toBe(400);
    expect((await client.call('get', '/me')).body.stage).toBe('code');
    expect((await client.call('post', '/auth/setup', { userId: who.user.id })).status).toBe(400);
  });
});

describe('a recovery code', () => {
  const withRecovery = async () => {
    const who = await setUp();
    const res = await who.client.call('post', '/auth/setup/confirm', {
      code: kit.code(who.secret),
    });
    const codes = res.body.recoveryCodes as string[];
    kit.remember(...codes);
    return { ...who, codes };
  };

  it('works once, however it is typed', async () => {
    const who = await withRecovery();
    const [first, second] = who.codes as [string, string];
    expect((await enter(await kit.passwordStep(who), first)).body).toEqual({ stage: 'full' });
    const again = await kit.passwordStep(who);
    expect((await enter(again, first)).status).toBe(400);
    expect((await enter(again, ` ${second.toLowerCase().replace('-', ' ')} `)).status).toBe(200);
    expect(
      (await kit.events(who.user.id)).filter((kind) => kind === 'recovery_code_used'),
    ).toHaveLength(2);
  });

  it('works for one of several parallel requests', async () => {
    const who = await withRecovery();
    const clients = await Promise.all(Array.from({ length: 4 }, () => kit.passwordStep(who)));
    const statuses = (await Promise.all(clients.map((client) => enter(client, who.codes[0]!)))).map(
      (r) => r.status,
    );
    expect(statuses.sort()).toEqual([200, 400, 400, 400]);
  });

  it('belongs to one person and is stored only as a hash', async () => {
    const [mine, theirs] = [await withRecovery(), await withRecovery()];
    expect((await enter(await kit.passwordStep(mine), theirs.codes[0]!)).status).toBe(400);
    const rows = await h.db.accounts.recoveryCode.findMany({ where: { userId: mine.user.id } });
    const stored = rows.map((row) => Buffer.from(row.codeHash).toString('latin1')).join('\n');
    for (const code of mine.codes) expect(stored).not.toContain(code.replace('-', ''));
  });
});

it('keeps codes, secrets and emails out of the logs', () => kit.expectCleanLogs());
