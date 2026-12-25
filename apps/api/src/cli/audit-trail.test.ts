import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  createDatabase,
  saveAuditEvent,
  saveSecurityEvent,
  sealKey,
  type SealKeys,
} from '@sentineldesk/database';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../test/harness';
import { createTestDatabase } from '../../test/setup';
import { batch, sealOldEvents, verifyChain, verifyTrail } from './audit-trail';

/**
 * A database of its own: these tests change it as its owner could, behind the back of the API, and
 * check all of it, which the events that other tests invent would not pass.
 */
let h: ReturnType<typeof createHarness>;
let owner: pg.Client;
let key: ReturnType<typeof sealKey>;
let keys: SealKeys;
beforeAll(async () => {
  const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
  Object.assign(process.env, await createTestDatabase(`${name}_seals`));
  h = createHarness();
  key = sealKey(h.config.SECRET_KEY);
  keys = [key];
  owner = new pg.Client({ connectionString: process.env.DATABASE_OWNER_URL });
  await owner.connect();
}, 60_000);
afterAll(async () => {
  await owner.end();
  await h.close();
});

const eventOf = (organizationId: string, action: string, data = {}) => ({
  organizationId,
  actorName: 'Pia Lund',
  action,
  recordType: 'organization',
  recordId: organizationId,
  changes: { name: { from: null, to: 'Ünï 1.0' }, order: { b: 1, a: [2.5, null] } },
  requestId: 'test',
  ...data,
});
const add = (organizationId: string, action: string, db = h.db) =>
  db.forOrganization(organizationId, (t) => saveAuditEvent(t, eventOf(organizationId, action)));

/** An organization whose trail has five events. */
async function createTrail() {
  const org = await h.createOrg();
  const ids: string[] = [];
  for (const action of ['organization.created', 'one', 'two', 'three', 'four'])
    ids.push((await add(org.id, action)).id);
  return { id: org.id, ids };
}
type Trail = Awaited<ReturnType<typeof createTrail>>;
const check = (chain: string | null, db = h.db) => verifyChain(db, keys, chain);

/** Without the checks that PostgreSQL makes, as its owner can. */
const asOwner = async (sql: string, values: unknown[] = []) => {
  await owner.query('begin');
  await owner.query('set local session_replication_role = replica');
  const { rowCount } = await owner.query(sql, values);
  await owner.query('commit');
  return rowCount;
};
const remove = async (id: string) => {
  await asOwner('delete from audit_event where id = $1', [id]);
  await asOwner('delete from audit_seal where event_id = $1', [id]);
};
const readEnd = async (id: string) =>
  (await owner.query('select * from audit_chain where id = $1', [id])).rows[0];
const putEnd = (id: string, { number, last_seal, key_id, seal }: Record<string, unknown>) =>
  asOwner(
    'update audit_chain set number = $2, last_seal = $3, key_id = $4, seal = $5 where id = $1',
    [id, number, last_seal, key_id, seal],
  );

describe('changes made directly in the database are found', () => {
  const change = (what: string) => (t: Trail) =>
    asOwner(`update audit_event set ${what} where id = $1`, [t.ids[2]]);
  const changed = /^Event number 3 \(.+\) does not match its seal/;
  const swap = (a: number, b: number, column: string, table = 'audit_event', id = 'id') => {
    return ({ ids }: Trail) =>
      asOwner(
        `update ${table} t set ${column} = o.${column} from ${table} o
         where (t.${id}, o.${id}) in (($1, $2), ($2, $1))`,
        [ids[a], ids[b]],
      );
  };

  it.each<[string, (trail: Trail) => Promise<unknown>, RegExp]>([
    ['another action', change(`action = 'other'`), changed],
    ['another name', change(`actor_name = 'Someone'`), changed],
    ['another time', change(`at = at - interval '1 millisecond'`), changed],
    ['an impossible time', change(`at = 'infinity'`), /^Event number 3 \(.+, no time\) does not/],
    ['a reason that was not there', change(`reason = ''`), changed],
    ['a change inside the changes', change(`changes = '{"name": {"from": null}}'`), changed],
    [
      'a number that only looks the same',
      change(`changes = jsonb_set(changes, '{order,b}', '1.0')`),
      changed,
    ],
    ['another record', change('record_id = gen_random_uuid()'), changed],
    ['another request', change(`request_id = 'x'`), changed],
    ['swapped texts', swap(2, 3, 'action'), changed],
    ['swapped times', swap(2, 3, 'at'), changed],
    [
      'swapped seals',
      async ({ ids }) => {
        await owner.query('alter table audit_seal drop constraint audit_seal_pkey');
        await asOwner(
          `update audit_seal set event_id = case event_id when $1 then $2::uuid else $1 end
           where event_id in ($1, $2)`,
          [ids[2], ids[3]],
        );
        await owner.query('alter table audit_seal add primary key (event_id)');
      },
      changed,
    ],
    [
      'an event marked as sealed later',
      ({ ids }) => asOwner('update audit_seal set later = true where event_id = $1', [ids[2]]),
      changed,
    ],
    [
      'a removed event',
      ({ ids }) => asOwner('delete from audit_event where id = $1', [ids[2]]),
      /^Event number 3 \(.+\) was removed/,
    ],
    ['a removed event and its seal', ({ ids }) => remove(ids[2]!), /^Event number 3 is missing/],
    [
      'a removed event, with the numbers after it closed up',
      async ({ id, ids }) => {
        await remove(ids[2]!);
        for (const number of [4, 5])
          await asOwner(
            'update audit_seal set number = number - 1 where organization_id = $1 and number = $2',
            [id, number],
          );
      },
      changed,
    ],
    [
      'the last event removed',
      ({ ids }) => remove(ids[4]!),
      /^The trail should have 5 events, but ends after number 4/,
    ],
    [
      'the last event removed, and the end moved',
      async ({ id, ids }) => {
        await remove(ids[4]!);
        const { rows } = await owner.query('select seal from audit_seal where event_id = $1', [
          ids[3],
        ]);
        await putEnd(id, { ...(await readEnd(id)), number: 4, last_seal: rows[0].seal });
      },
      /^The record of where the trail ends, after number 4, is wrong/,
    ],
    [
      'an added event',
      ({ id }) =>
        asOwner(
          `insert into audit_event (id, organization_id, actor_name, action, record_type, record_id, request_id)
           values (gen_random_uuid(), $1, 'x', 'x', 'x', gen_random_uuid(), 'x')`,
          [id],
        ),
      /^An event has no seal/,
    ],
    [
      'the whole trail removed',
      async ({ id }) => {
        for (const table of ['audit_event', 'audit_seal', 'audit_chain'])
          await asOwner(`delete from ${table} where organization_id = $1`, [id]);
      },
      /^The event that created this organization is missing/,
    ],
  ])('%s', async (_name, tamper, expected) => {
    const trail = await createTrail();
    expect(await check(trail.id)).toMatchObject({ problem: null, checked: 5, later: 0 });
    await tamper(trail);
    expect((await check(trail.id)).problem).toMatch(expected);
  });

  it('is found in account events too', async () => {
    const event = await h.db.accountsTransaction((t) =>
      saveSecurityEvent(t, { kind: 'sign_in', ip: '10.0.0.1', requestId: 'test' }),
    );
    const problem = async () => (await check(null)).problem;
    expect(await problem()).toMatch(/seal-old/);
    await owner.query(`update security_event set ip = '10.0.0.2' where id = $1`, [event.id]);
    expect(await problem()).toMatch(/does not match its seal/);
    await owner.query(`update security_event set ip = '10.0.0.1' where id = $1`, [event.id]);
    expect(await problem()).toMatch(/seal-old/);
  });

  it('cannot be hidden by the next event, which says so for ever', async () => {
    const { id, ids } = await createTrail();
    await remove(ids[4]!);
    const end = await readEnd(id);
    const { rows } = await owner.query('select seal from audit_seal where event_id = $1', [ids[3]]);
    await putEnd(id, { ...end, number: 4, last_seal: rows[0].seal });

    const broken: (string | null)[] = [];
    const other = createDatabase(process.env.DATABASE_URL!, {
      secretKey: h.config.SECRET_KEY,
      onBrokenChain: (chain) => broken.push(chain),
    });
    await add(id, 'five', other);
    await add(id, 'six', other);
    await other.close();
    expect(broken).toEqual([id]);
    expect(await check(id)).toMatchObject({
      checked: 4,
      problem: expect.stringMatching(/^Event number 5 .+ was the first after the end/),
    });
  });

  it('goes on after the end was removed, and says so', async () => {
    const { id } = await createTrail();
    await asOwner('delete from audit_chain where id = $1', [id]);
    await add(id, 'five');
    expect((await check(id)).problem).toMatch(/^Event number 6 .+ was the first after the end/);
  });

  it('finds an older end that was put back while the API runs, but not after a restart', async () => {
    const { id } = await createTrail();
    const old = await readEnd(id);
    const later = await add(id, 'five');
    await remove(later.id);
    await putEnd(id, old);
    // The known limit: this is exactly how the trail once was. Only its length tells.
    expect(await check(id)).toMatchObject({ problem: null, checked: 5 });

    await add(id, 'again');
    expect((await check(id)).problem).toMatch(/^Event number 6 .+ was the first after the end/);
  });
});

describe('writing', () => {
  it('refuses an event without a seal, and saves nothing of that change', async () => {
    const org = await h.createOrg();
    const slug = `renamed-${org.slug}`;
    await expect(
      h.db.forOrganization(org.id, async (t) => {
        await t.organization.update({ where: { id: org.id }, data: { slug } });
        await t.auditEvent.create({ data: eventOf(org.id, 'x') });
      }),
    ).rejects.toThrow();
    await expect(
      h.db.accounts.securityEvent.create({ data: { kind: 'x', requestId: 'x' } }),
    ).rejects.toThrow();
    const [row, events] = await h.db.forOrganization(org.id, async (t) => [
      await t.organization.findFirstOrThrow(),
      await t.auditEvent.count(),
    ]);
    expect([row.slug, events]).toEqual([org.slug, 0]);
  });

  it('undoes the change when its seal cannot be saved', async () => {
    const { id } = await createTrail();
    const admin = await h.createPerson(await orgOf(id), 'admin');
    const name = `no_${randomUUID().replaceAll('-', '')}`;
    await owner.query(
      `alter table audit_seal add constraint ${name} check (number < 6 or organization_id <> '${id}')`,
    );
    const { slug } = await orgOf(id);
    const rename = () =>
      admin.client.call('patch', `/orgs/${slug}`, { name: 'Renamed', version: 1 });
    expect((await rename()).status).toBe(500);
    await owner.query(`alter table audit_seal drop constraint ${name}`);
    expect((await orgOf(id)).name).not.toBe('Renamed');
    expect(await check(id)).toMatchObject({ problem: null, checked: 5 });
    // Nothing was left behind, so the next change works.
    expect((await rename()).status).toBe(200);
    expect(await check(id)).toMatchObject({ problem: null, checked: 6 });
  });

  const orgOf = async (id: string) =>
    (await h.db.forOrganization(id, (t) => t.organization.findUniqueOrThrow({ where: { id } })))!;

  it('keeps one order when many people change different things at once', async () => {
    const { id } = await createTrail();
    const org = await orgOf(id);
    const people = await Promise.all([
      h.createPerson(org, 'admin'),
      ...Array.from({ length: 9 }, () => h.createPerson(org, 'manager')),
    ]);
    const project = await h.createProject(org, people[0]!, people);
    const tasks = await Promise.all(people.map((person) => h.createTask(org, project, person)));
    const base = `/orgs/${org.slug}`;
    const answers = await Promise.all(
      people.flatMap(({ client, membershipId }, i) => {
        const mine = `${base}/tasks/${tasks[i]!.id}`;
        const next = `${base}/tasks/${tasks[(i + 1) % tasks.length]!.id}`;
        return [
          client.call('post', `${mine}/comments`, { body: 'Mine' }),
          client.call('post', `${next}/comments`, { body: 'Next' }),
          client.call('post', `${base}/teams`, { name: `Team ${i}`, memberIds: [membershipId] }),
          client.call('patch', mine, { title: `Renamed ${i}`, version: 1 }),
        ];
      }),
    );
    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([200]));
    expect(await check(id)).toMatchObject({ problem: null, checked: 5 + answers.length });
  });

  it('starts one chain when the first two events come together', async () => {
    const org = await h.createOrg();
    await Promise.all(['organization.created', 'a', 'b', 'c'].map((name) => add(org.id, name)));
    expect(await check(org.id)).toMatchObject({ problem: null, checked: 4 });
  });

  it('checks a trail of more than one batch', async () => {
    const org = await h.createOrg();
    const first = await h.db.forOrganization(org.id, async (t) => {
      const event = await saveAuditEvent(t, eventOf(org.id, 'organization.created'));
      for (let i = 0; i < batch; i++) await saveAuditEvent(t, eventOf(org.id, 'x'));
      return event;
    });
    expect(await check(org.id)).toMatchObject({ problem: null, checked: batch + 1 });
    await remove(first.id);
    expect((await check(org.id)).problem).toMatch(/^Event number 1 is missing/);
  });
});

describe('the commands', () => {
  const run = (file: string, env: Record<string, string> = {}) =>
    new Promise<{ code: number; output: string }>((resolve) => {
      execFile(
        process.execPath,
        ['--import', 'tsx', fileURLToPath(new URL(file, import.meta.url))],
        { env: { ...process.env, NODE_ENV: 'test', WEB_ORIGIN: 'http://localhost:3000', ...env } },
        (error, stdout, stderr) =>
          resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr }),
      );
    });
  const verify = (env?: Record<string, string>) => run('./audit-verify.ts', env);

  it('seal older events once, can be stopped halfway, and then find everything in order', async () => {
    // Everything above was tampered with, so start again: two organizations from before the seals.
    await owner.query(
      'truncate audit_seal, audit_chain, audit_event, security_event, organization cascade',
    );
    const orgs = [await h.createOrg(), await h.createOrg()];
    const old = async (id: string, action: string, at: string) =>
      h.ownerDb.forOrganization(id, (t) =>
        t.auditEvent.create({ data: eventOf(id, action, { at: new Date(at) }) }),
      );
    for (const { id } of orgs) {
      await old(id, 'organization.created', '2026-01-01');
      for (const action of ['a', 'b', 'c', 'd']) await old(id, action, '2026-01-02');
    }
    for (let i = 0; i < 3; i++)
      await owner.query(
        `insert into security_event (id, kind, request_id) values (gen_random_uuid(), 'sign_in', 'x')`,
      );
    // The API already works, and its new events come first in the chain.
    await add(orgs[0]!.id, 'new');
    expect((await verify()).code).toBe(1);

    // Stops after two batches, in the middle of the first organization.
    let steps = 0;
    const stops = {
      ...h.db,
      forOrganization: ((...args: Parameters<typeof h.db.forOrganization>) => {
        if (++steps > 2) throw new Error('stopped');
        return h.db.forOrganization(...args);
      }) as typeof h.db.forOrganization,
    };
    await expect(sealOldEvents(stops, key, 2)).rejects.toThrow('stopped');
    expect(await sealOldEvents(h.db, key, 2)).toMatchObject({ already: false });

    const good = await verify();
    expect(good.output.match(/^OK/gm)).toHaveLength(3);
    expect(good.code).toBe(0);
    for (const { id } of orgs) expect(good.output).toContain(`Organization ${id}: `);
    expect(good.output).toContain('6 events, 5 of them sealed later');
    expect(good.output).toContain('Accounts: 4 events, 3 of them sealed later');

    // A second run must not make an event that someone added look genuine.
    await old(orgs[1]!.id, 'added', '2026-01-03');
    const again = await run('./audit-seal-old.ts');
    expect(again).toMatchObject({ code: 0, output: expect.stringContaining('already done') });
    const bad = await verify();
    expect(bad.code).toBe(1);
    expect(bad.output.match(/^PROBLEM/gm)).toHaveLength(1);
    expect(bad.output).toMatch(
      new RegExp(`^PROBLEM +Organization ${orgs[1]!.id}: An event has no seal`, 'm'),
    );
    expect(bad.output).not.toMatch(/Pia|Ünï|Org |10\.0/);
  }, 60_000);

  it('name the first problem of each organization, and events sealed with another key', async () => {
    const reports: (string | null)[] = [];
    expect(await verifyTrail(h.db, keys, ({ problem }) => reports.push(problem))).toBe(false);
    expect(reports.map((problem) => problem !== null).toSorted()).toEqual([false, false, true]);

    const SECRET_KEY = randomBytes(32).toString('base64');
    const { code, output } = await verify({ SECRET_KEY });
    expect(code).toBe(1);
    expect(output.match(/was sealed with another key/g)).toHaveLength(3);
    expect(output).not.toContain(SECRET_KEY);
  });

  it('stop with a short message when the database cannot be reached', async () => {
    const url = new URL(process.env.DATABASE_URL!);
    url.port = '1';
    const { code, output } = await verify({ DATABASE_URL: url.toString() });
    expect(code).toBe(1);
    expect(output).toMatch(/^Could not check the trail \(\w+\)\.\s*$/);
  });
});
