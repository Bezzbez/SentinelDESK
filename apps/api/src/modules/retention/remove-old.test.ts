import { randomBytes, randomUUID } from 'node:crypto';
import {
  createDatabase,
  removeOldSecurityEvents,
  saveSecurityEvent,
  sealedOld,
  type SealKeys,
} from '@sentineldesk/database';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness, type Org } from '../../../test/harness';
import { createTestDatabase } from '../../../test/setup';
import { sealOldEvents, verifyChain } from '../../cli/audit-trail';
import { takeOverTrail } from '../../cli/keys';
import { newToken, sealKeysOf } from '../../core/crypto';
import { createLimits } from '../../core/limits';
import { issueToken } from '../auth/one-time';
import { removeOldRecords } from './remove-old';

/** A database of its own: the trail of account events is checked as a whole. */
let h: ReturnType<typeof createHarness>;
let owner: pg.Client, api: pg.Client;
let keys: SealKeys;
const log = { info: vi.fn(), error: vi.fn() };
beforeAll(async () => {
  const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
  Object.assign(process.env, await createTestDatabase(`${name}_old`));
  h = createHarness();
  keys = sealKeysOf(h.config);
  owner = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL });
  api = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await Promise.all([owner.connect(), api.connect()]);
}, 60_000);
afterAll(async () => {
  await Promise.all([owner.end(), api.end(), h.close()]);
});
beforeEach(() => void vi.clearAllMocks());

const day = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * day);
const clean = (options = {}, db = h.db, config = h.config) =>
  removeOldRecords(db, config, log as never, options);

describe('sessions and links', () => {
  const endedSession = (userId: string, ended: Date, lastUsedAt = ended) =>
    h.db.accounts.session.create({
      data: { tokenHash: randomBytes(32), userId, stage: 'full', expiresAt: ended, lastUsedAt },
    });
  const sessionsOf = (userId: string) =>
    h.db.accounts.session.findMany({ where: { userId }, orderBy: { expiresAt: 'asc' } });

  it('are removed 30 days after they ended, and not before', async () => {
    const { user } = await h.createPerson();
    for (const days of [40, 31]) await endedSession(user.id, daysAgo(days));
    const kept = await endedSession(user.id, daysAgo(29));
    for (const days of [31, 29]) {
      await issueToken(h.db.accounts, user.id, 'password_reset');
      await h.db.accounts.oneTimeToken.updateMany({
        where: { userId: user.id, expiresAt: { gt: new Date() } },
        data: { expiresAt: daysAgo(days) },
      });
    }
    expect(await clean()).toMatchObject({ sessions: 2, links: 1 });
    // The one that ended lately, and the one in use.
    const left = await sessionsOf(user.id);
    expect(left).toHaveLength(2);
    expect(left[0]!.id).toBe(kept.id);
    expect(await h.db.accounts.oneTimeToken.count({ where: { userId: user.id } })).toBe(1);
    expect(await clean()).toMatchObject({ sessions: 0, links: 0 });
  });

  it('leave behind when someone was last here', async () => {
    const org = await h.createOrg();
    const admin = await h.createPerson(org, 'admin');
    const away = await h.createPerson(org);
    await h.db.accounts.session.updateMany({
      where: { userId: away.user.id },
      data: { expiresAt: daysAgo(59), lastUsedAt: daysAgo(60) },
    });
    const latest = daysAgo(50);
    await endedSession(away.user.id, daysAgo(49), latest);
    const seen = async () => {
      const { body } = await admin.client.call('get', `/orgs/${org.slug}/members`);
      const { members } = body as { members: { id: string; lastSeenAt: string }[] };
      return members.find(({ id }) => id === away.membershipId)!.lastSeenAt;
    };
    expect(await seen()).toBe(latest.toISOString());
    // One at a time, the older one first.
    await clean({ size: 1 });
    expect(await sessionsOf(away.user.id)).toEqual([]);
    expect(await seen()).toBe(latest.toISOString());
  });

  it('wait for nobody: who is signing in just then is left for the next time', async () => {
    const { user } = await h.createPerson();
    await endedSession(user.id, daysAgo(31));
    await h.db.accountsTransaction(async (t) => {
      await t.user.update({ where: { id: user.id }, data: { updatedAt: new Date() } });
      expect(await clean()).toMatchObject({ sessions: 0 });
    });
    expect(await clean()).toMatchObject({ sessions: 1 });
  });

  it('cannot be removed earlier, whatever the API asks for', async () => {
    const { user } = await h.createPerson();
    await api.query('select remove_old_sessions(1000), remove_old_tokens(1000)');
    expect(await sessionsOf(user.id)).toHaveLength(1);
    for (const table of ['session', 'one_time_token'])
      await expect(api.query(`delete from ${table}`)).rejects.toThrow(/permission denied/);
  });
});

it('counters of rate limits go an hour after they end', async () => {
  const [over, running] = [randomUUID(), randomUUID()];
  const add = (key: string, expire: number) =>
    owner.query('insert into rate_limit (key, points, expire) values ($1, 1, $2)', [key, expire]);
  await add(over, Date.now() - 2 * 3_600_000);
  await add(running, Date.now());
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const limits = createLimits(process.env.DATABASE_URL!);
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  vi.useRealTimers();
  const left = async () =>
    (await owner.query('select key from rate_limit where key in ($1, $2)', [over, running])).rows;
  await expect.poll(left).toEqual([{ key: running }]);
  await limits.close();
});

describe('invitations', () => {
  const invite = (org: Org, days: number) =>
    h.db.forOrganization(org.id, (t) =>
      t.invitation.create({
        data: {
          organizationId: org.id,
          email: `${randomUUID()}@halden.example`,
          role: 'member',
          tokenHash: Buffer.from(newToken()),
          expiresAt: daysAgo(days),
        },
      }),
    );
  const left = async (org: Org) =>
    (await h.db.forOrganization(org.id, (t) => t.invitation.findMany())).map(({ id }) => id);

  it('are removed 12 months after they ended, also in a suspended organization', async () => {
    const [org, suspended] = [await h.createOrg(), await h.createOrg()];
    for (const days of [400, 370]) await invite(org, days);
    await invite(suspended, 400);
    await h.db.forOrganization(suspended.id, (t) =>
      t.organization.update({ where: { id: suspended.id }, data: { status: 'suspended' } }),
    );
    const [recent, open] = [await invite(org, 350), await invite(org, -5)];
    expect(await clean({ size: 1 })).toMatchObject({ invitations: 3 });
    expect(await left(org)).toEqual([recent.id, open.id]);
    expect(await left(suspended)).toEqual([]);
  });

  it('cannot be removed earlier or from another organization by the API', async () => {
    const [mine, other] = [await h.createOrg(), await h.createOrg()];
    await invite(mine, 350);
    await invite(other, 400);
    await api.query('begin');
    await api.query(`select set_config('app.org_id', $1, true)`, [mine.id]);
    expect((await api.query('delete from invitation')).rowCount).toBe(0);
    await api.query('rollback');
    expect([await left(mine), await left(other)].map(({ length }) => length)).toEqual([1, 1]);
  });
});

describe('account events', () => {
  const save = (days: number, kind = 'sign_in') =>
    h.ownerDb.accountsTransaction((t) =>
      saveSecurityEvent(t, { kind, ip: '10.0.0.1', requestId: 'test', at: daysAgo(days) }),
    );
  const check = () => verifyChain(h.db, keys, null);
  const eventsLeft = () => h.db.accounts.securityEvent.count();
  /** Without the checks that PostgreSQL makes, as its owner can. */
  const asOwner = async (sql: string, values: unknown[] = []) => {
    await owner.query('begin');
    await owner.query('set local session_replication_role = replica');
    await owner.query(sql, values);
    await owner.query('commit');
  };

  const startAgain = async () => {
    await owner.query('truncate audit_seal, audit_chain, security_event, security_event_start');
    // The one from before remembers how long the trail was.
    await h.close();
    h = createHarness();
  };
  /** Six old events, the mark that everything has a seal, and three newer ones. */
  let ids: string[];
  const build = async () => {
    await startAgain();
    ids = [];
    for (const days of [500, 480, 460, 440, 420, 400]) ids.push((await save(days)).id);
    await sealOldEvents(h.db, keys[0]);
    for (const days of [300, 200, 100]) ids.push((await save(days)).id);
  };
  beforeEach(build);

  it('are removed after 12 months, and the trail stays whole', async () => {
    expect(await check()).toMatchObject({ problem: null, checked: 10, removed: 0 });
    expect(await clean()).toMatchObject({ securityEvents: 6 });
    expect(await eventsLeft()).toBe(4);
    expect(await check()).toMatchObject({ problem: null, checked: 10, removed: 6 });
    await save(0);
    expect(await clean()).toMatchObject({ securityEvents: 0 });
    expect(await check()).toMatchObject({ problem: null, checked: 11, removed: 6 });
    expect(log.error).not.toHaveBeenCalled();
  });

  it('go in small batches, also when two processes do it at once', async () => {
    const stop = new AbortController();
    stop.abort();
    expect(await clean({ signal: stop.signal })).toMatchObject({ securityEvents: 0 });
    const [a, b] = await Promise.all([clean({ size: 2 }), clean({ size: 2 })]);
    // Who comes second may stop early. The next run does the rest.
    const { securityEvents } = await clean({ size: 2 });
    expect(a.securityEvents + b.securityEvents + securityEvents).toBe(6);
    expect(await check()).toMatchObject({ problem: null, checked: 10, removed: 6 });
    expect(log.error).not.toHaveBeenCalled();
  });

  it('stay when a newer one comes before them, and the last one always stays', async () => {
    // Sealed after a newer one, as those from before the seals were.
    await save(500);
    expect(await clean()).toMatchObject({ securityEvents: 6 });
    expect(await eventsLeft()).toBe(5);

    await startAgain();
    for (const [days, kind] of [
      [500, sealedOld],
      [480, 'sign_in'],
      [470, 'sign_in'],
    ] as const)
      await save(days, kind);
    expect(await clean()).toMatchObject({ securityEvents: 2 });
    expect(await check()).toMatchObject({ problem: null, checked: 3, removed: 2 });
    // The mark is gone, and still a second run seals nothing that someone added.
    expect(await sealOldEvents(h.db, keys[0])).toMatchObject({ already: true });
  });

  it('stay until the ones from before the seals were sealed', async () => {
    await startAgain();
    for (const days of [500, 480, 100]) await save(days);
    expect(await clean()).toMatchObject({ securityEvents: 0 });
    expect(await eventsLeft()).toBe(3);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['changed', () => asOwner(`update security_event set ip = 'x' where id = $1`, [ids[2]])],
    ['removed', () => asOwner('delete from security_event where id = $1', [ids[2]])],
    [
      'marked',
      () => asOwner('update audit_seal set after_break = true where event_id = $1', [ids[2]]),
    ],
    [
      'made older',
      () => asOwner(`update security_event set at = $1 where kind = $2`, [daysAgo(390), sealedOld]),
    ],
  ])('all stay as evidence when one of them was %s', async (_what, tamper) => {
    await tamper();
    const before = await eventsLeft();
    expect(await clean()).toMatchObject({ securityEvents: 0 });
    expect(await eventsLeft()).toBe(before);
    expect(log.error).toHaveBeenCalledWith(expect.stringMatching(/audit:verify/));
    expect((await check()).problem).toMatch(/^Event number [37] /);
  });

  it('cannot be removed by the API before their time', async () => {
    const remove = (upTo: number, after = 0) =>
      api.query(`select remove_old_security_events($1, $2, 'x', '\\x00') as amount`, [after, upTo]);
    for (const upTo of [7, 10, 11, 0, -1])
      await expect(remove(upTo), String(upTo)).rejects.toThrow(/must stay/);
    // Not in the middle either.
    expect((await remove(5, 3)).rows).toEqual([{ amount: 0 }]);
    await expect(api.query('delete from security_event')).rejects.toThrow(/permission denied/);
    await expect(api.query('delete from security_event_start')).rejects.toThrow(/permission/);
    await expect(
      api.query(`insert into security_event_start values (1, 5, '\\x00', 'x', '\\x00')`),
    ).rejects.toThrow(/permission denied/);
    expect(await eventsLeft()).toBe(10);

    // What is old enough can go, but without the key it shows.
    expect((await remove(6)).rows).toEqual([{ amount: 6 }]);
    expect((await check()).problem).toMatch(/record of which old events were removed is wrong/);
    expect(await clean()).toMatchObject({ securityEvents: 0 });
    expect(log.error).toHaveBeenCalled();
  });

  describe('and nobody can hide another removal behind it', () => {
    beforeEach(() => clean());
    const remove = async (id: string) => {
      await asOwner('delete from security_event where id = $1', [id]);
      await asOwner('delete from audit_seal where event_id = $1', [id]);
    };

    it('the next ones removed too', async () => {
      const { rows } = await owner.query('select * from audit_seal order by number limit 1');
      await remove(rows[0].event_id);
      expect((await check()).problem).toMatch(/^Event number 7 is missing/);
      await asOwner('update security_event_start set number = 7');
      expect((await check()).problem).toMatch(/record of which old events/);
      await asOwner('update security_event_start set last_seal = $1', [rows[0].seal]);
      expect((await check()).problem).toMatch(/record of which old events/);
    });

    it('the record itself removed', async () => {
      await asOwner('delete from security_event_start');
      expect((await check()).problem).toMatch(/^Event number 1 is missing/);
    });

    it('an old event put back, with other words', async () => {
      await asOwner(
        `insert into security_event (id, kind, request_id) values ($1, 'sign_in', 'x')`,
        [ids[1]],
      );
      expect((await check()).problem).toMatch(/^An event has no seal/);
      await asOwner(`insert into audit_seal values ($1, null, 2, 1, $2, false, false, '\\x00')`, [
        ids[1],
        keys[0].id,
      ]);
      expect((await check()).problem).toMatch(/^Event number 2 was removed long ago/);
    });
  });

  it('can be removed while the trail is being checked', async () => {
    for (let i = 0; i < 8; i++) {
      const [report] = await Promise.all([check(), clean({ size: 1 })]);
      expect(report).toMatchObject({ problem: null, checked: 10 });
      await build();
    }
  });

  it('go on being removed after the key was changed, and the old key cannot say so', async () => {
    // Two under the old key, which stays right for them until the change.
    await h.db.forAccountTrail((t) => removeOldSecurityEvents(t, keys, 2));
    const before = (await owner.query('select * from security_event_start')).rows[0];
    expect(before.number).toBe(2);

    const changed = {
      ...h.config,
      SECRET_KEY: randomBytes(32),
      OLD_SECRET_KEYS: [h.config.SECRET_KEY],
    };
    const db = createDatabase(process.env.DATABASE_URL!, { secretKey: changed.SECRET_KEY });
    const checkAll = () => verifyChain(db, sealKeysOf(changed), null);
    await takeOverTrail(db, changed);
    expect(await checkAll()).toMatchObject({ problem: null, checked: 10, removed: 2 });
    expect(await clean({}, db, changed)).toMatchObject({ securityEvents: 4 });
    expect(await checkAll()).toMatchObject({ problem: null, checked: 10, removed: 6 });

    await asOwner('update security_event_start set key_id = $1, seal = $2', [
      before.key_id,
      before.seal,
    ]);
    expect((await checkAll()).problem).toMatch(/seal of the replaced key/);
    await db.close();
  });
});
