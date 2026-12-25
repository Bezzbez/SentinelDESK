import { randomBytes, randomUUID } from 'node:crypto';
import { Name } from '@sentineldesk/contracts';
import { createDatabase, saveSecurityEvent } from '@sentineldesk/database';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { networkOf } from '../src/core/address';
import { loadConfig } from '../src/core/config';
import { createLimits } from '../src/core/limits';
import { accountKit, awayFromStepEdge } from '../src/modules/auth/fixtures';
import { createHarness } from './harness';

/** What the independent security review of Milestone 1 found, one test for each fix. */
const h = createHarness();
const kit = accountKit(h);
afterAll(() => h.close());

const tokenIn = (text: string) => /#([\w-]{43})/.exec(text)![1]!;
const mailsTo = (email: string) => h.outbox.filter((mail) => mail.to === email);
const settled = () => new Promise((resolve) => setTimeout(resolve, 300));

describe('a removed admin', () => {
  it.each(['suspended', 'demoted'])(
    'cannot come back with an old invitation once %s',
    async (how) => {
      const org = await h.createOrg();
      const boss = await h.createPerson(org, 'admin');
      const removed = await h.createPerson(org, 'admin');
      const [theirs, other] = [`${randomUUID()}@halden.example`, `${randomUUID()}@halden.example`];
      await removed.client.call('post', `/orgs/${org.slug}/invitations`, {
        email: theirs,
        role: 'admin',
      });
      await boss.client.call('post', `/orgs/${org.slug}/invitations`, {
        email: other,
        role: 'member',
      });
      const members = `/orgs/${org.slug}/members/${removed.membershipId}`;
      const done =
        how === 'suspended'
          ? await boss.client.call('post', `${members}/suspend`)
          : await boss.client.call('patch', members, { role: 'manager', version: 1 });
      expect(done.status).toBe(200);

      const accept = async (email: string) =>
        h.newClient().call('post', '/auth/invitation/accept', {
          token: tokenIn((await h.waitForMail(email)).text),
          name: 'Someone New',
          password: kit.newPassword(),
        });
      expect((await accept(theirs)).status).toBe(404);
      expect((await accept(other)).status).toBe(200);
      const events = await h.db.forOrganization(org.id, (t) =>
        t.auditEvent.findMany({ where: { action: 'invitation.revoked' } }),
      );
      expect(events).toEqual([expect.objectContaining({ actorId: boss.membershipId })]);
    },
  );
});

describe('someone who has only the password', () => {
  it('cannot end the sessions of the owner', async () => {
    const owner = await kit.personWithApp();
    for (let i = 0; i < 12; i++) await kit.passwordStep(owner);
    expect((await owner.client.call('get', '/me')).status).toBe(200);
  });

  it('cannot use up the requests of the owner', async () => {
    const owner = await kit.personWithApp();
    const other = await kit.passwordStep(owner);
    const answers: number[] = [];
    for (let i = 0; i < 13; i++)
      for (const res of await Promise.all(
        Array.from({ length: 10 }, () => other.call('post', '/auth/setup')),
      ))
        answers.push(res.status);
    expect(answers).toContain(429);
    expect((await owner.client.call('patch', '/me', { name: 'Still me' })).status).toBe(200);
  });

  it('blocks the code step only until the owner chooses a new password, and the owner is told', async () => {
    await awayFromStepEdge();
    const owner = await kit.personWithApp();
    const other = await kit.passwordStep(owner);
    for (let i = 0; i < 5; i++) await other.call('post', '/auth/code', { code: '000000' });
    expect((await h.waitForMail(owner.user.email)).subject).toContain('may know your');

    await h.newClient().call('post', '/auth/password-reset', { email: owner.user.email });
    const token = tokenIn((await h.waitForMail(owner.user.email, 2)).text);
    const password = kit.newPassword();
    await h.newClient().call('post', '/auth/password-reset/confirm', { token, password });
    const client = h.newClient();
    await kit.signIn(client, owner.user.email, password);
    const res = await client.call('post', '/auth/code', { code: kit.code(owner.secret) });
    expect(res.status).toBe(200);
  });

  it('gets 20 wrong codes a day, also when the owner signs in between', async () => {
    const owner = await kit.personWithApp();
    let wrong = 0;
    for (let round = 0; round < 7; round++) {
      // What a successful sign-in of the owner does.
      await h.limits.clear('code', owner.user.id);
      const other = await kit.passwordStep(owner);
      for (let i = 0; i < 4; i++)
        if ((await other.call('post', '/auth/code', { code: '000000' })).status === 400) wrong++;
    }
    expect(wrong).toBe(20);
  });
});

describe('guessing passwords', () => {
  it('counts a whole home network as one visitor', async () => {
    const { user } = await kit.person();
    const client = h.newClient();
    const answers: number[] = [];
    for (let i = 1; i <= 7; i++) {
      client.ip = `2001:db8:${process.pid.toString(16)}:2::${i}`;
      answers.push((await kit.signIn(client, user.email, 'a wrong password here')).status);
    }
    expect(answers).toEqual([401, 401, 401, 401, 401, 429, 429]);
  });

  it('warns the owner once when many addresses take part, and never locks them out', async () => {
    const { user, password } = await kit.person();
    for (let i = 0; i < 33; i++)
      await kit.signIn(h.newClient(), user.email, 'a wrong password here');
    expect((await h.waitForMail(user.email)).subject).toContain('Many wrong passwords');
    await settled();
    expect(mailsTo(user.email)).toHaveLength(1);
    expect((await kit.signIn(h.newClient(), user.email, password)).status).toBe(200);
  });

  it.each([
    ['198.51.100.7', '198.51.100.7'],
    ['::ffff:198.51.100.7', '198.51.100.7'],
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
    ['2001:0db8:0001:0002::9', '2001:db8:1:2::/64'],
    ['2001:db8::9', '2001:db8:0:0::/64'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['1.2.3.4:5678', 'unknown'],
    ['', 'unknown'],
  ])('counts %s as %s', (address, network) => expect(networkOf(address)).toBe(network));
});

it('a stranger cannot cancel a reset link or use up the requests of the owner', async () => {
  const { user } = await kit.person();
  const ask = (client = h.newClient()) =>
    client.call('post', '/auth/password-reset', { email: user.email });
  const stranger = h.newClient();
  await ask();
  const token = tokenIn((await h.waitForMail(user.email)).text);
  for (let i = 0; i < 6; i++) await ask(stranger);
  await h.waitForMail(user.email, 4);
  await ask();
  await h.waitForMail(user.email, 5);
  const confirm = { token, password: kit.newPassword() };
  const res = await h.newClient().call('post', '/auth/password-reset/confirm', confirm);
  expect(res.status).toBe(204);
});

it('an organization that suspended someone no longer sees or ends their sign-ins', async () => {
  const [former, current] = [await h.createOrg(), await h.createOrg()];
  const admin = await h.createPerson(former, 'admin');
  const person = await h.createPerson(current, 'member');
  const { id } = await h.db.forOrganization(former.id, (t) =>
    t.membership.create({
      data: {
        organizationId: former.id,
        userId: person.user.id,
        role: 'member',
        status: 'suspended',
      },
    }),
  );
  await person.client.call('get', '/me');
  const { members } = (await admin.client.call('get', `/orgs/${former.slug}/members`)).body as {
    members: { id: string; lastSeenAt: string | null }[];
  };
  expect(members.find((m) => m.id === id)?.lastSeenAt).toBeNull();
  const end = await admin.client.call('post', `/orgs/${former.slug}/members/${id}/end-sessions`);
  expect([end.status, end.body.error.code]).toEqual([409, 'MEMBER_SUSPENDED']);
  expect((await person.client.call('get', `/orgs/${current.slug}`)).status).toBe(200);
});

it('a platform admin cannot become the first admin of an organization', async () => {
  const platform = await h.createPerson(undefined, 'member', { isPlatformAdmin: true });
  const { client, user } = platform;
  const make = (adminEmail: string) =>
    client.call('post', '/platform/orgs', {
      name: 'Customer',
      slug: `customer-${randomUUID().slice(0, 8)}`,
      adminEmail,
    });
  expect((await make(user.email)).body.error.code).toBe('PLATFORM_ADMIN');
  const made = await make(`${randomUUID()}@halden.example`);
  const again = await client.call('post', `/platform/orgs/${made.body.id}/invite-admin`, {
    email: user.email,
  });
  expect([again.status, again.body.error.code]).toEqual([409, 'PLATFORM_ADMIN']);

  // Someone who was invited first and became a platform admin afterwards.
  const later = `${randomUUID()}@halden.example`;
  await make(later);
  const token = tokenIn((await h.waitForMail(later)).text);
  const promoted = await h.createPerson(undefined, 'member', { isPlatformAdmin: true });
  await h.ownerDb.accounts.user.update({ where: { id: promoted.user.id }, data: { email: later } });
  const accept = await promoted.client.call('post', '/auth/invitation/accept', { token });
  expect([accept.status, accept.body.error.code]).toEqual([409, 'PLATFORM_ADMIN']);
});

describe('names', () => {
  it.each([
    'Halden\nYour account closes today',
    'See https://halden.example/verify',
    'www.halden.example',
    'x\u202eevil',
    '\u200b',
    'a\u0000b',
    'a\ud800b',
    '\u3164',
    'Ma\u200cra',
    'SentinelDesk platform',
    'Sentinel Desk',
    'ＳentinelDesk',
  ])('refuses %j', (name) => expect(Name.safeParse(name).success).toBe(false));

  it.each([
    'Mara Lindqvist',
    "Siobhán O'Neill-Ruiz",
    '山田 太郎',
    'علی\u200cرضا',
    'Booking.com',
    'Łódź & Co. 24/7',
  ])('accepts %s', (name) => expect(Name.safeParse(name).success).toBe(true));

  it('answers 400 instead of failing, and records a new name', async () => {
    const { client, user } = await kit.person();
    expect((await client.call('patch', '/me', { name: 'a\u0000b' })).status).toBe(400);
    expect((await client.call('get', '/orgs/%00')).status).toBe(404);
    expect((await client.call('patch', '/me', { name: 'New Name' })).status).toBe(200);
    expect(await kit.events(user.id)).toEqual(['name_changed']);
  });
});

it('one person cannot keep everyone else waiting', async () => {
  const org = await h.createOrg();
  const { client } = await h.createPerson(org, 'member');
  const flood = await Promise.all(
    Array.from({ length: 200 }, () => client.call('get', `/orgs/${org.slug}/members`)),
  );
  const count = (status: number) => flood.filter((res) => res.status === status).length;
  expect(count(429)).toBeGreaterThan(0);
  expect(count(200) + count(429)).toBe(200);
  expect((await client.call('get', '/me')).status).toBe(200);
});

it('renews recovery codes at most 5 times an hour', async () => {
  const { client, password, user, secret } = await kit.personWithApp();
  const answers: number[] = [];
  for (let i = 0; i < 6; i++) {
    await h.db.accounts.totpCredential.update({
      where: { userId: user.id },
      data: { lastUsedStep: 0 },
    });
    const body = { password, code: kit.code(secret) };
    answers.push((await client.call('post', '/me/recovery-codes', body)).status);
  }
  expect(answers).toEqual([200, 200, 200, 200, 200, 429]);
});

describe('the database', () => {
  it('may close its connections without stopping the API', async () => {
    // Connections of their own, because other tests share this database at the same time.
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set('application_name', 'dropped');
    const lost: Error[] = [];
    const limits = createLimits(url.toString(), (error) => lost.push(error));
    const db = createDatabase(url.toString(), { secretKey: h.config.SECRET_KEY });
    await limits.use('read', randomUUID());
    await db.accounts.user.count();
    const owner = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL });
    await owner.connect();
    const { rowCount } = await owner.query(
      `select pg_terminate_backend(pid) from pg_stat_activity
       where datname = current_database() and application_name = 'dropped'`,
    );
    await owner.end();
    expect(rowCount).toBeGreaterThanOrEqual(2);
    await expect.poll(() => lost.length).toBeGreaterThan(0);
    expect(await limits.use('read', randomUUID())).toBeGreaterThan(0);
    expect(await db.accounts.user.count()).toBeGreaterThan(0);
    await Promise.all([limits.close(), db.close()]);
  });

  it('keeps the API from making platform admins or choosing the time of an event', async () => {
    const org = await h.createOrg();
    const { user } = await h.createPerson(org);
    await expect(
      h.db.accounts.user.update({ where: { id: user.id }, data: { isPlatformAdmin: true } }),
    ).rejects.toThrow();
    const event = await h.db.accountsTransaction((accounts) =>
      saveSecurityEvent(accounts, { kind: 'test', requestId: 'test', at: new Date(0) }),
    );
    const saved = await h.db.accounts.securityEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(Date.now() - saved.at.getTime()).toBeLessThan(60_000);
  });

  it('gives the platform no way to change organizations in bulk', async () => {
    await h.createOrg();
    const { count } = await h.db.forPlatform((db) =>
      db.organization.updateMany({ data: { status: 'suspended' } }),
    );
    expect(count).toBe(0);
  });
});

it('checks replaced keys as strictly as the one in use, and never shows them', () => {
  const key = () => randomBytes(32).toString('base64');
  const [one, two] = [key(), key()];
  const load = (old: string) =>
    loadConfig({ ...process.env, SECRET_KEY: one, OLD_SECRET_KEYS: old });
  expect(load('').OLD_SECRET_KEYS).toEqual([]);
  expect(load(two).OLD_SECRET_KEYS).toEqual([Buffer.from(two, 'base64')]);
  const short = randomBytes(31).toString('base64');
  for (const bad of [short, `${two},${short}`, `${two},`, `${two} `, `${two},${two}`, one, 'x']) {
    let message = '';
    try {
      load(bad);
    } catch (error) {
      message = String(error);
    }
    expect(message, 'is refused').toContain('OLD_SECRET_KEYS');
    for (const secret of [one, two, short]) expect(message).not.toContain(secret);
  }
});

it('refuses settings that would send data unencrypted', () => {
  const load = (change: Record<string, string>) => () => loadConfig({ ...process.env, ...change });
  expect(load({ WEB_ORIGIN: 'http://desk.halden.example' })).toThrow('WEB_ORIGIN');
  expect(load({ WEB_ORIGIN: 'https://desk.halden.example' })).not.toThrow();
  expect(load({ DATABASE_URL: 'postgresql://a:b@db.halden.example/x' })).toThrow('DATABASE_URL');
  expect(
    load({ DATABASE_URL: 'postgresql://a:b@db.halden.example/x?sslmode=verify-full' }),
  ).not.toThrow();
});
