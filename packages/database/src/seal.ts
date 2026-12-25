import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Prisma } from './generated/client';

/**
 * Every event gets a seal: an HMAC over the event, its number and the seal before it. The key is
 * not in the database, so whoever changes the database directly cannot make a matching one.
 * docs/data-model.md, "Seals", has the exact format. A new format gets a new number, and the old
 * one stays readable here.
 */
const format = 1;
type Db = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;
/** Null is the chain of account events, which belong to no organization. */
export type ChainOf = string | null;
const accountChain = '00000000-0000-0000-0000-000000000000';

export interface SealKey {
  /** Says which key made a seal, and nothing about the key itself. */
  id: string;
  secret: Uint8Array;
}

/** From the API's own secret, under a label of its own, so no other use can produce a seal. */
export function sealKey(secretKey: Uint8Array): SealKey {
  const secret = new Uint8Array(hkdfSync('sha256', secretKey, '', 'sentineldesk/audit-seal/1', 32));
  const id = createHmac('sha256', secret).update('key id').digest('hex').slice(0, 8);
  return { id, secret };
}

const hmac = ({ secret }: SealKey, parts: unknown[]) =>
  new Uint8Array(createHmac('sha256', secret).update(JSON.stringify(parts)).digest());
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && timingSafeEqual(a, b);

// ---------- What is sealed ----------

/**
 * Every column as the text PostgreSQL stores, so that writing and checking read the same thing and
 * no number or time is rounded on the way. Used in both places: changing it changes the format.
 */
const eventText = (chain: ChainOf) =>
  chain
    ? Prisma.sql`array[e.id::text, e.organization_id::text, extract(epoch from e.at)::text,
        e.actor_id::text, e.actor_name, e.action, e.record_type, e.record_id::text,
        e.changes::text, e.reason, e.request_id]`
    : Prisma.sql`array[e.id::text, extract(epoch from e.at)::text, e.user_id::text, e.kind, e.ip,
        e.request_id]`;
const events = (chain: ChainOf) =>
  chain ? Prisma.sql`audit_event e` : Prisma.sql`security_event e`;
const inChain = (column: Prisma.Sql, chain: ChainOf) =>
  chain ? Prisma.sql`${column} = ${chain}::uuid` : Prisma.sql`${column} is null`;
const sealsOf = (chain: ChainOf) => inChain(Prisma.sql`s.organization_id`, chain);
const eventsOf = (chain: ChainOf) =>
  chain ? inChain(Prisma.sql`e.organization_id`, chain) : Prisma.sql`true`;

interface Sealed {
  number: number;
  later: boolean;
  afterBreak: boolean;
  text: (string | null)[];
}
const sealOf = (
  key: SealKey,
  chain: ChainOf,
  before: Uint8Array | null,
  { number, later, afterBreak, text }: Sealed,
) =>
  hmac(key, [
    chain ? 'audit_event' : 'security_event',
    format,
    chain ?? accountChain,
    number,
    later,
    afterBreak,
    before && hex(before),
    text,
  ]);

const sealOfEnd = (key: SealKey, chain: ChainOf, number: number, lastSeal: Uint8Array) =>
  hmac(key, ['end', format, chain ?? accountChain, number, hex(lastSeal)]);

// ---------- Writing ----------

interface End {
  number: number;
  lastSeal: Uint8Array;
  keyId: string;
  seal: Uint8Array;
}
const readEnd = async (db: Db, chain: ChainOf, lock = Prisma.empty) =>
  (
    await db.$queryRaw<End[]>`
      select number, last_seal as "lastSeal", key_id as "keyId", seal
      from audit_chain where id = ${chain ?? accountChain}::uuid ${lock}`
  )[0];

const isGenuine = (key: SealKey, chain: ChainOf, end: End) =>
  end.keyId === key.id && same(end.seal, sealOfEnd(key, chain, end.number, end.lastSeal));

/** Makes other events of this chain wait until this transaction ends. */
async function lockEnd(db: Db, chain: ChainOf): Promise<End | undefined> {
  const lock = Prisma.sql`for update`;
  const end = await readEnd(db, chain, lock);
  if (end) return end;
  // The first event of all. Another first one may be on its way, and then this waits for it.
  const none = new Uint8Array();
  const created = await db.$executeRaw`
    insert into audit_chain (id, organization_id, number, last_seal, key_id, seal)
    values (${chain ?? accountChain}::uuid, ${chain}::uuid, 0, ${none}, '', ${none})
    on conflict do nothing`;
  return created ? undefined : readEnd(db, chain, lock);
}

/**
 * Seals events of this transaction. Call it last: it locks the end of the chain, and nothing may be
 * locked after that, or two transactions could wait for each other.
 * `atLeast` is a number this chain has already reached.
 */
export async function sealEvents(
  db: Db,
  key: SealKey,
  chain: ChainOf,
  ids: string[],
  { later = false, atLeast = 0 } = {},
): Promise<{ number: number; broken: boolean }> {
  const found = await db.$queryRaw<{ id: string; text: (string | null)[] }[]>`
    select e.id, ${eventText(chain)} as text
    from unnest(${ids}::uuid[]) with ordinality as wanted (id, place)
    join ${events(chain)} on e.id = wanted.id and ${eventsOf(chain)}
    order by wanted.place`;
  if (found.length !== ids.length) throw new Error('An event to seal is missing.');

  const end = await lockEnd(db, chain);
  let last = end && { number: end.number, seal: end.lastSeal };
  let broken = false;
  if (!end || !isGenuine(key, chain, end) || end.number < atLeast) {
    // Sealing the new event as usual would hide what happened to the end of the chain. Work goes
    // on, but this event says for ever that something was wrong before it.
    const [real] = await db.$queryRaw<{ number: number; seal: Uint8Array }[]>`
      select number, seal from audit_seal s where ${sealsOf(chain)} order by number desc limit 1`;
    broken = Boolean(end || real || atLeast);
    last = real;
  }

  let { number, seal } = last ?? { number: 0, seal: null as Uint8Array | null };
  const rows = found.map(({ id, text }, index) => {
    number += 1;
    const afterBreak = broken && index === 0;
    seal = sealOf(key, chain, seal, { number, later, afterBreak, text });
    return { id, number, afterBreak, seal: hex(seal) };
  });
  // Both in one statement, because others wait for this lock.
  await db.$executeRaw`
    with sealed as (
      insert into audit_seal
        (event_id, organization_id, number, format, key_id, later, after_break, seal)
      select id, ${chain}::uuid, number, ${format}, ${key.id}, ${later}, after_break,
        decode(seal, 'hex')
      from unnest(${rows.map((row) => row.id)}::uuid[], ${rows.map((row) => row.number)}::int[],
        ${rows.map((row) => row.afterBreak)}::boolean[], ${rows.map((row) => row.seal)}::text[])
        as row (id, number, after_break, seal))
    update audit_chain set number = ${number}, last_seal = ${seal}, key_id = ${key.id},
      seal = ${sealOfEnd(key, chain, number, seal!)}
    where id = ${chain ?? accountChain}::uuid`;
  return { number, broken };
}

// ---------- Checking ----------

/** Seals in their order, each with the event it belongs to if that is still there. */
export const readSeals = (db: Db, chain: ChainOf, after: number, take: number) =>
  db.$queryRaw<SealRow[]>`
    select s.number, s.event_id as "eventId", s.format, s.key_id as "keyId", s.later,
      s.after_break as "afterBreak", s.seal, e.at,
      case when e.id is not null then ${eventText(chain)} end as text,
      ${chain ? Prisma.sql`e.action` : Prisma.sql`e.kind`} as action
    from audit_seal s
    left join ${events(chain)} on e.id = s.event_id and ${eventsOf(chain)}
    where ${sealsOf(chain)} and s.number > ${after}
    order by s.number limit ${take}`;
export interface SealRow extends Omit<Sealed, 'text'> {
  eventId: string;
  format: number;
  keyId: string;
  seal: Uint8Array;
  at: Date | null;
  text: Sealed['text'] | null;
  action: string | null;
}

/** `before` is the seal with the number before this one. */
export function checkSeal(
  key: SealKey,
  chain: ChainOf,
  before: Uint8Array | null,
  row: SealRow,
): 'ok' | 'no event' | 'other key' | 'other format' | 'changed' {
  if (!row.text) return 'no event';
  if (row.format !== format) return 'other format';
  if (row.keyId !== key.id) return 'other key';
  return same(row.seal, sealOf(key, chain, before, { ...row, text: row.text })) ? 'ok' : 'changed';
}

export async function readChainEnd(db: Db, key: SealKey, chain: ChainOf) {
  const end = await readEnd(db, chain);
  return end && { number: end.number, genuine: isGenuine(key, chain, end) };
}

/** Events without a seal, oldest first, from a place in that order. */
export const findUnsealed = (
  db: Db,
  chain: ChainOf,
  after: { at: Date; id: string } | null,
  take: number,
) =>
  db.$queryRaw<{ id: string; at: Date }[]>`
    select e.id, e.at from ${events(chain)}
    where ${eventsOf(chain)}
      and not exists (select from audit_seal s where s.event_id = e.id and ${sealsOf(chain)})
      ${after ? Prisma.sql`and (e.at, e.id) > (${after.at.toISOString()}::timestamptz, ${after.id}::uuid)` : Prisma.empty}
    order by e.at, e.id limit ${take}`;
