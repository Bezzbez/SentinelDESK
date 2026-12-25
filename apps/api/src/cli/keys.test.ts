import { execFile } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  createDatabase,
  type Database,
  OtherKeyError,
  saveAuditEvent,
  saveSecurityEvent,
  sealEvents,
  sealKey,
} from '@sentineldesk/database';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../test/harness';
import { createTestDatabase } from '../../test/setup';
import { decrypt, encrypt, keyId, type Keys, sealKeysOf } from '../core/crypto';
import { checkKeysAtStart } from '../core/keys';
import { accountKit, awayFromStepEdge } from '../modules/auth/fixtures';
import { lockPerson } from '../modules/auth/replace-session';
import {
  confirmNextAuthenticator,
  startAuthenticator,
  startNextAuthenticator,
} from '../modules/auth/totp';
import { sealOldEvents, verifyChain, verifyTrail } from './audit-trail';
import { keysInUse, renewSecrets, takeOverTrail } from './keys';

/** One key after the other, as in the settings of a server over the years. */
const [first, second, third] = [randomBytes(32), randomBytes(32), randomBytes(32)];
const atFirst: Keys = { SECRET_KEY: first, OLD_SECRET_KEYS: [] };
const afterChange: Keys = { SECRET_KEY: second, OLD_SECRET_KEYS: [first] };
const afterTwo: Keys = { SECRET_KEY: third, OLD_SECRET_KEYS: [second, first] };
const withoutOld: Keys = { SECRET_KEY: second, OLD_SECRET_KEYS: [] };

const text = ({ SECRET_KEY, OLD_SECRET_KEYS }: Keys) => ({
  SECRET_KEY: SECRET_KEY.toString('base64'),
  OLD_SECRET_KEYS: OLD_SECRET_KEYS.map((key) => key.toString('base64')).join(','),
});
/** An API with these keys, on the database of this file. */
const apiWith = (keys: Keys) => {
  Object.assign(process.env, text(keys));
  return createHarness();
};

type Harness = ReturnType<typeof createHarness>;
let old: Harness, now: Harness;
let owner: pg.Client;
const extra: Database[] = [];
const databaseWith = (key: Buffer, url = process.env.DATABASE_URL!) => {
  const db = createDatabase(url, { secretKey: key });
  extra.push(db);
  return db;
};
beforeAll(async () => {
  const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
  Object.assign(process.env, await createTestDatabase(`${name}_keys`));
  old = apiWith(atFirst);
  now = apiWith(afterChange);
  owner = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL });
  await owner.connect();
}, 60_000);
afterAll(async () => {
  await owner.end();
  await Promise.all([old.close(), now.close(), ...extra.map((db) => db.close())]);
});

const add = (db: Database, organizationId: string, action: string) =>
  db.forOrganization(organizationId, (t) =>
    saveAuditEvent(t, {
      organizationId,
      actorName: 'Pia Lund',
      action,
      recordType: 'organization',
      recordId: organizationId,
      requestId: 'test',
    }),
  );
/** An organization with three events from before the change of the key. */
async function createTrail() {
  const org = await old.createOrg();
  const ids: string[] = [];
  for (const action of ['organization.created', 'one', 'two'])
    ids.push((await add(old.db, org.id, action)).id);
  return { id: org.id, ids };
}
type Trail = Awaited<ReturnType<typeof createTrail>>;
const check = (id: string | null, keys = afterChange) => verifyChain(now.db, sealKeysOf(keys), id);
/** For one organization, so that the trails of other tests stay as they are. */
const only = (db: Database, ...ids: string[]): Database => ({
  ...db,
  forPlatform: async (work) => {
    const found = (await db.forPlatform(work)) as { id: string }[];
    return found.filter(({ id }) => ids.includes(id)) as never;
  },
});
const change = (id: string, keys = afterChange, options = {}) =>
  takeOverTrail(only(now.db, id), keys, options);

describe('the audit trail over a change of the key', () => {
  it('goes on, unbroken, and is checked with both keys', async () => {
    const { id } = await createTrail();
    expect(await change(id)).toMatchObject({ done: 1, 'other key': 0 });
    // Quiet ones are right too, and a second run changes nothing.
    expect(await check(id)).toMatchObject({ problem: null, checked: 3 });
    expect(await change(id)).toMatchObject({ done: 0, already: 1 });
    await add(now.db, id, 'three');
    await add(now.db, id, 'four');
    expect(await check(id)).toMatchObject({ problem: null, checked: 5 });
    expect((await check(id, withoutOld)).problem).toMatch(/^Event number 1 .+ with another key/);
  });

  it('is refused until someone takes it over, instead of being marked as broken', async () => {
    const { id } = await createTrail();
    await expect(add(now.db, id, 'too early')).rejects.toThrow(OtherKeyError);
    const log = { fatal: vi.fn(), error: vi.fn() };
    expect(await checkKeysAtStart(now.db, now.config, log as never)).toBe(false);
    expect(log.fatal).toHaveBeenCalledOnce();
    expect(await check(id)).toMatchObject({ problem: expect.stringMatching(/keys:take-over/) });

    await change(id);
    // An API that still has the old key can add nothing more.
    await expect(add(old.db, id, 'too late')).rejects.toThrow(OtherKeyError);
    await add(now.db, id, 'three');
    expect(await check(id)).toMatchObject({ problem: null, checked: 4 });
  });

  it('keeps every event when it is taken over while people work', async () => {
    const { id } = await createTrail();
    const early = Array.from({ length: 10 }, (_, i) => add(old.db, id, `early ${i}`));
    const [, ...results] = await Promise.allSettled([change(id), ...early]);
    const saved = results.filter(({ status }) => status === 'fulfilled').length;
    await add(now.db, id, 'after');
    expect(await check(id)).toMatchObject({ problem: null, checked: 3 + saved + 1 });
  });

  it('accepts only the key before, unless someone names an older one', async () => {
    const { id } = await createTrail();
    // The second key came and went, but this end is still of the first.
    expect(await change(id, afterTwo)).toMatchObject({ done: 0, 'other key': 1 });
    expect(await change(id, afterTwo, { from: keyId(first) })).toMatchObject({ done: 1 });
    expect(await check(id, afterTwo)).toMatchObject({ problem: null, checked: 3 });
    await expect(change(id, afterTwo, { from: '00000000' })).rejects.toThrow(/No key/);
  });

  it('goes over two changes', async () => {
    const { id } = await createTrail();
    await change(id);
    await add(now.db, id, 'three');
    await change(id, afterTwo);
    await add(databaseWith(third), id, 'four');
    expect(await check(id, afterTwo)).toMatchObject({ problem: null, checked: 5 });
  });

  it('checks a copy from before the change with the keys of that time', async () => {
    const { id } = await createTrail();
    expect((await check(id)).problem).toMatch(new RegExp(`"--key ${keyId(first)}"`));
    expect(await check(id, atFirst)).toMatchObject({ problem: null, checked: 3 });
  });

  it('does not repair a trail that was broken before', async () => {
    const [cut, wrong] = [await createTrail(), await createTrail()];
    await asOwner('delete from audit_event where id = $1', [cut.ids[2]]);
    await asOwner('delete from audit_seal where event_id = $1', [cut.ids[2]]);
    await asOwner('update audit_chain set number = 2 where id = $1', [wrong.id]);
    await change(cut.id);
    await change(wrong.id);
    expect((await check(cut.id)).problem).toMatch(/should have 3 events, but ends after number 2/);
    expect((await check(wrong.id)).problem).toMatch(/where the trail ends/);
    await add(now.db, wrong.id, 'next');
    expect((await check(wrong.id)).problem).toMatch(/^Event number 4 .+ was the first after/);
  });

  it('goes on without a lost key, and says so for ever', async () => {
    const { id } = await createTrail();
    expect(await change(id, withoutOld)).toMatchObject({ 'other key': 1, lost: 0 });
    expect(await change(id, withoutOld, { lost: true })).toMatchObject({ lost: 1 });
    await add(now.db, id, 'three');
    const { rows } = await owner.query(
      `select after_break from audit_seal where organization_id = $1 order by number`,
      [id],
    );
    expect(rows.map((row) => row.after_break)).toEqual([false, false, false, true]);
  });
});

/** Without the checks that PostgreSQL makes, as its owner can. */
async function asOwner(sql: string, values: unknown[] = []) {
  await owner.query('begin');
  await owner.query('set local session_replication_role = replica');
  await owner.query(sql, values);
  await owner.query('commit');
}

describe('someone with the database and the replaced key', () => {
  const readChain = async (id: string) =>
    (await owner.query('select * from audit_chain where id = $1', [id])).rows[0];
  const putChain = (id: string, { number, last_seal, key_id, seal }: Record<string, unknown>) =>
    asOwner(
      `insert into audit_chain values ($1, $1, $2, $3, $4, $5) on conflict (id) do update
       set number = excluded.number, last_seal = excluded.last_seal, key_id = excluded.key_id,
         seal = excluded.seal`,
      [id, number, last_seal, key_id, seal],
    );
  /** Seals these events from the first on with the old key, as the API did back then. */
  const sealAgain = async (id: string, ids: string[]) => {
    await asOwner('delete from audit_seal where event_id = any($1)', [ids]);
    await asOwner('delete from audit_chain where id = $1', [id]);
    await old.db.forOrganization(id, (t) => sealEvents(t, sealKey(first), id, ids));
  };
  const rewrite = async ({ id, ids }: Trail) => {
    await asOwner(`update audit_event set actor_name = 'Someone else' where id = $1`, [ids[1]]);
    await sealAgain(id, ids);
  };

  it('cannot change what is older, when nothing happened since', async () => {
    const trail = await createTrail();
    await change(trail.id);
    const end = await readChain(trail.id);
    await rewrite(trail);
    // With their own end, and with the real one.
    expect((await check(trail.id)).problem).toMatch(/ends with a seal of the replaced key/);
    await expect(add(now.db, trail.id, 'next')).rejects.toThrow(OtherKeyError);
    await putChain(trail.id, end);
    expect((await check(trail.id)).problem).toMatch(
      /does not end with the event that number 3 was/,
    );
  });

  it('cannot change what is older, when events came after it', async () => {
    const trail = await createTrail();
    await change(trail.id);
    await add(now.db, trail.id, 'three');
    const end = await readChain(trail.id);
    const { rows } = await owner.query(
      'select * from audit_seal where organization_id = $1 and number = 4',
      [trail.id],
    );
    await asOwner('delete from audit_seal where event_id = $1', [rows[0].event_id]);
    await rewrite(trail);
    // The later event with its real seal, and the real end.
    await asOwner(
      `insert into audit_seal select * from json_populate_record(null::audit_seal, $1)`,
      [{ ...rows[0], seal: `\\x${rows[0].seal.toString('hex')}` }],
    );
    await putChain(trail.id, end);
    expect((await check(trail.id)).problem).toMatch(/^Event number 4 .+ does not match its seal/);
  });

  it('cannot add an event that looks genuine', async () => {
    const trail = await createTrail();
    await change(trail.id);
    await add(now.db, trail.id, 'three');
    const real = await readChain(trail.id);
    // The end that the old key would have given this trail: docs/data-model.md, "Seals".
    const secret = sealKey(first).secret;
    const parts = ['end', 1, trail.id, 4, real.last_seal.toString('hex')];
    const seal = createHmac('sha256', secret).update(JSON.stringify(parts)).digest();
    await putChain(trail.id, { ...real, key_id: keyId(first), seal });
    await add(old.db, trail.id, 'forged');
    // For the old key alone, nothing is wrong with the new event.
    const { rows } = await owner.query(
      'select number, after_break from audit_seal where organization_id = $1 and key_id = $2',
      [trail.id, keyId(first)],
    );
    expect(rows).toContainEqual({ number: 5, after_break: false });

    expect((await check(trail.id)).problem).toMatch(/^Event number 5 .+ already been replaced/);
    expect(await checkKeysAtStart(now.db, now.config, { fatal: vi.fn() } as never)).toBe(false);
    await expect(add(now.db, trail.id, 'next')).rejects.toThrow(OtherKeyError);
    // Nor does it help to put the real end back.
    await putChain(trail.id, real);
    expect((await check(trail.id)).problem).toMatch(/already been replaced/);
  });
});

describe('the secrets of authenticator apps', () => {
  const kitOf = (h: Harness) => accountKit(h);
  const stored = (userId: string) =>
    now.db.accounts.totpCredential.findUniqueOrThrow({ where: { userId } });
  const codeWorks = async (
    h: Harness,
    who: Awaited<ReturnType<typeof personWithApp>>,
    steps = 0,
  ) => {
    const client = await kitOf(h).passwordStep(who);
    const code = kitOf(h).code(who.secret, steps);
    return (await client.call('post', '/auth/code', { code })).status;
  };
  const personWithApp = () => kitOf(old).personWithApp();
  /** Signing in writes account events, whose trail must know the new key. */
  beforeAll(async () => {
    await old.db.accountsTransaction((t) => saveSecurityEvent(t, { kind: 'x', requestId: 'x' }));
    await takeOverTrail(only(now.db), afterChange);
  });

  it('can be read with the old key, then with the new one alone', async () => {
    await awayFromStepEdge();
    const [who, unnamed] = [await personWithApp(), await personWithApp()];
    // Written before keys had names.
    await owner.query('update totp_credential set key_id = null where user_id = $1', [
      unnamed.user.id,
    ]);
    expect(await codeWorks(now, who, -1)).toBe(200);
    expect(await codeWorks(now, unnamed, -1)).toBe(200);

    expect((await keysInUse(now.db, afterChange)).unnamed).toBe(1);
    expect(await renewSecrets(now.db, afterChange)).toMatchObject({ unreadable: [] });
    const { keys, unnamed: left } = await keysInUse(now.db, afterChange);
    expect(left).toBe(0);
    expect(keys.find(({ place }) => place === 'old')).toMatchObject({
      id: keyId(first),
      secrets: 0,
    });
    for (const { user, secret } of [who, unnamed]) {
      const row = await stored(user.id);
      expect(row.keyId).toBe(keyId(second));
      expect(decrypt(withoutOld, { data: row.secret, keyId: row.keyId }, user.id)).toBe(secret);
    }
    expect(await codeWorks(now, who)).toBe(200);
    expect(await renewSecrets(now.db, afterChange)).toEqual({ renewed: 0, unreadable: [] });
  });

  it('are renewed for an app that is only prepared, and for suspended people', async () => {
    const who = await personWithApp();
    const next = await old.db.accountsTransaction((t) =>
      startNextAuthenticator(t, atFirst, who.user),
    );
    await old.db.accounts.user.update({
      where: { id: who.user.id },
      data: { status: 'suspended' },
    });
    await renewSecrets(now.db, afterChange);
    const row = await stored(who.user.id);
    const read = (data: Uint8Array<ArrayBuffer>, id: string | null) =>
      decrypt(withoutOld, { data, keyId: id }, who.user.id);
    expect(read(row.secret, row.keyId)).toBe(who.secret);
    expect(read(row.nextSecret!, row.nextKeyId)).toBe(next.secret);
  });

  it('can be renewed in parts, stopped and started again', async () => {
    const people = [];
    for (let i = 0; i < 5; i++) people.push(await personWithApp());
    let steps = 0;
    const stops = {
      ...now.db,
      accountsTransaction: ((run) => {
        if (++steps > 2) throw new Error('stopped');
        return now.db.accountsTransaction(run);
      }) as Database['accountsTransaction'],
    };
    await expect(renewSecrets(stops, afterChange, 2)).rejects.toThrow('stopped');
    expect(await renewSecrets(now.db, afterChange, 2)).toEqual({ renewed: 3, unreadable: [] });
    for (const { user, secret } of people) {
      const row = await stored(user.id);
      expect(decrypt(withoutOld, { data: row.secret, keyId: row.keyId }, user.id)).toBe(secret);
    }
  });

  it('lose no change: a setup that starts over in between keeps its new secret', async () => {
    const { user } = await kitOf(old).person();
    await startAuthenticator(old.db.accounts, atFirst, user);
    let fresh = '';
    const between = {
      ...now.db,
      accountsTransaction: ((run) =>
        now.db.accountsTransaction((t) =>
          run({
            ...t,
            user: t.user,
            totpCredential: {
              updateMany: t.totpCredential.updateMany,
              findUnique: async (args: never) => {
                const found = await t.totpCredential.findUnique(args);
                fresh = (await startAuthenticator(now.db.accounts, afterChange, user)).secret;
                return found;
              },
            },
          } as never),
        )) as Database['accountsTransaction'],
    };
    await renewSecrets(between, afterChange);
    const row = await stored(user.id);
    expect(decrypt(withoutOld, { data: row.secret, keyId: row.keyId }, user.id)).toBe(fresh);
  });

  it('lose no change: a new app that is being confirmed stays confirmed', async () => {
    await awayFromStepEdge();
    const who = await personWithApp();
    const { secret } = await old.db.accountsTransaction((t) =>
      startNextAuthenticator(t, atFirst, who.user),
    );
    const code = kitOf(now).code(secret);
    let renewing: Promise<unknown> | undefined;
    const confirmed = await now.db.accountsTransaction(async (t) => {
      await lockPerson(t, who.user.id);
      renewing = renewSecrets(now.db, afterChange);
      await new Promise((resolve) => setTimeout(resolve, 300));
      return confirmNextAuthenticator(t, afterChange, who.user.id, code);
    });
    await renewing;
    expect(confirmed).toBe(true);
    const row = await stored(who.user.id);
    expect(row.nextSecret).toBeNull();
    expect(decrypt(withoutOld, { data: row.secret, keyId: row.keyId }, who.user.id)).toBe(secret);
  });

  it('are left alone and counted when no key opens them', async () => {
    const who = await personWithApp();
    const lost: Keys = { SECRET_KEY: randomBytes(32), OLD_SECRET_KEYS: [] };
    const { data, keyId: id } = encrypt(lost, who.secret, who.user.id);
    await now.db.accounts.totpCredential.update({
      where: { userId: who.user.id },
      data: { secret: data, keyId: id },
    });
    const { unreadable } = await renewSecrets(now.db, afterChange);
    expect(unreadable).toEqual([who.user.id]);
    expect((await stored(who.user.id)).keyId).toBe(id);
    expect((await keysInUse(now.db, afterChange)).keys).toContainEqual(
      expect.objectContaining({ id, place: 'not in the settings', secrets: 1 }),
    );
    await now.db.accounts.totpCredential.delete({ where: { userId: who.user.id } });
  });
});

describe('the commands', () => {
  const run = (file: string, keys: Keys, args: string[] = []) =>
    new Promise<{ code: number; output: string }>((resolve) => {
      execFile(
        process.execPath,
        ['--import', 'tsx', fileURLToPath(new URL(file, import.meta.url)), ...args],
        {
          env: {
            ...process.env,
            NODE_ENV: 'test',
            WEB_ORIGIN: 'http://localhost:3000',
            ...text(keys),
          },
        },
        (error, stdout, stderr) =>
          resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr }),
      );
    });

  it('lead through a change of the key', async () => {
    // Everything above was tampered with, so start again, as an installation with the first key.
    await owner.query(
      'truncate audit_seal, audit_chain, audit_event, security_event, organization, "user" cascade',
    );
    // The ones from before remember how long the trail was, and would say that it was cut.
    const db = databaseWith(first);
    await sealOldEvents(db, sealKey(first));
    const { id } = await createTrail();
    const { user, secret } = await accountKit(old).personWithApp();
    expect((await run('./audit-verify.ts', atFirst)).output).toMatch(/^OK/);

    const outputs: string[] = [];
    const step = async (file: string, code: number, keys = afterChange, args: string[] = []) => {
      const result = await run(file, keys, args);
      outputs.push(result.output);
      expect(result.code, result.output).toBe(code);
      return result.output;
    };
    expect(await step('./audit-verify.ts', 1)).toMatch(/keys:take-over/);
    expect(await step('./audit-verify.ts', 0, afterChange, ['--key', keyId(first)])).toMatch(/^OK/);
    expect(await step('./keys-status.ts', 0)).toMatch(/1 still need it[^]+2 trails end with it/);
    expect(await step('./keys-status.ts', 1, withoutOld)).toMatch(/PROBLEM/);
    expect(await step('./keys-take-over.ts', 1, withoutOld)).toMatch(/OLD_SECRET_KEYS/);
    expect(await step('./keys-take-over.ts', 0)).toMatch(/^2 trails taken over/);
    expect(await step('./keys-take-over.ts', 1, afterChange, ['--what'])).toMatch(/Unknown option/);
    expect(await step('./keys-renew.ts', 0)).toMatch(/of 1 person/);
    await add(now.db, id, 'three');
    expect((await step('./audit-verify.ts', 0)).match(/^OK/gm)).toHaveLength(2);
    expect(await step('./keys-status.ts', 0)).toMatch(
      new RegExp(`Key ${keyId(first)}, old\\n +Authenticator secrets: no longer needed`),
    );
    for (const secretText of [
      ...text(afterChange).OLD_SECRET_KEYS.split(','),
      text(afterChange).SECRET_KEY,
      secret,
      user.email,
    ])
      expect(outputs.join('\n')).not.toContain(secretText);
    const reports: (string | null)[] = [];
    await verifyTrail(now.db, sealKeysOf(afterChange), ({ problem }) => reports.push(problem));
    expect(reports).toEqual([null, null]);
  }, 90_000);
});
