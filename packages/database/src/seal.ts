import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Prisma } from './generated/client';

/**
 * Every event gets a seal: an HMAC over the event, its number and the seal before it. The key is
 * not in the database, so whoever changes the database directly cannot make a matching one.
 * docs/data-model.md, "Seals", has the exact format. A new format gets a new number, and the old
 * one stays readable here.
 */
const format = 1;
export type Db = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;
/** Null is the chain of account events, which belong to no organization. */
export type ChainOf = string | null;
const accountChain = '00000000-0000-0000-0000-000000000000';

export interface SealKey {
  /** Says which key made a seal, and nothing about the key itself. */
  id: string;
  secret: Uint8Array;
}

/**
 * The key in use, then the ones it replaced, newest first. Only the first one ever makes a seal.
 * With the others, old seals can still be checked.
 */
export type SealKeys = readonly [current: SealKey, ...older: SealKey[]];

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

/** How the end of a chain is sealed, and also where it starts once old events were removed. */
const sealOfPlace = (
  place: 'end' | 'start',
  key: SealKey,
  chain: ChainOf,
  number: number,
  lastSeal: Uint8Array,
) => hmac(key, [place, format, chain ?? accountChain, number, hex(lastSeal)]);
const sealOfEnd = (key: SealKey, chain: ChainOf, number: number, lastSeal: Uint8Array) =>
  sealOfPlace('end', key, chain, number, lastSeal);

// ---------- Writing ----------

/** Another key was put in the settings, and the trail does not know it yet. */
export class OtherKeyError extends Error {
  override name = 'OtherKeyError';
}

interface End {
  number: number;
  lastSeal: Uint8Array;
  keyId: string;
  seal: Uint8Array;
}
const endIs = Prisma.sql`number, last_seal as "lastSeal", key_id as "keyId", seal`;
const readEnd = async (db: Db, chain: ChainOf): Promise<End | undefined> =>
  (
    await db.$queryRaw<End[]>`
      select ${endIs} from audit_chain where id = ${chain ?? accountChain}::uuid`
  )[0];
/** Makes other events of this chain wait until this transaction ends, in the order they came. */
const lockEnd = async (db: Db, chain: ChainOf): Promise<End | undefined> =>
  (
    await db.$queryRaw<End[]>`
      select ${endIs} from lock_audit_chain(${chain ?? accountChain}::uuid)`
  )[0];

const isGenuine = (key: SealKey, chain: ChainOf, end: End) =>
  end.keyId === key.id && same(end.seal, sealOfEnd(key, chain, end.number, end.lastSeal));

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
  // Going on would mark the chain as broken for ever, or let someone who knows a replaced key put
  // their own end in its place. Only "pnpm keys:take-over" accepts the end of a replaced key.
  if (end && end.keyId !== key.id)
    throw new OtherKeyError('The audit trail ends with a seal of another key.');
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
    insert into audit_chain (id, organization_id, number, last_seal, key_id, seal)
    values (${chain ?? accountChain}::uuid, ${chain}::uuid, ${number}, ${seal}, ${key.id},
      ${sealOfEnd(key, chain, number, seal!)})
    on conflict (id) do update set number = excluded.number, last_seal = excluded.last_seal,
      key_id = excluded.key_id, seal = excluded.seal`;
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
  keys: SealKeys,
  chain: ChainOf,
  before: Uint8Array | null,
  row: SealRow,
): 'ok' | 'no event' | 'other key' | 'other format' | 'changed' {
  if (!row.text) return 'no event';
  if (row.format !== format) return 'other format';
  const key = keys.find(({ id }) => id === row.keyId);
  if (!key) return 'other key';
  return same(row.seal, sealOf(key, chain, before, { ...row, text: row.text })) ? 'ok' : 'changed';
}

export async function readChainEnd(db: Db, key: SealKey, chain: ChainOf) {
  const end = await readEnd(db, chain);
  return end && { ...end, genuine: isGenuine(key, chain, end) };
}

/** Where the account events begin, once old ones were removed. Only the key in use may say so. */
export async function readStart(db: Db, key: SealKey) {
  const [start] = await db.$queryRaw<End[]>`select ${endIs} from security_event_start`;
  return start && { ...start, genuine: isGenuineStart(key, start) };
}
const isGenuineStart = (key: SealKey, start: End) =>
  start.keyId === key.id && same(start.seal, sealOfStart(key, start.number, start.lastSeal));
export const sealOfStart = (key: SealKey, number: number, lastSeal: Uint8Array) =>
  sealOfPlace('start', key, null, number, lastSeal);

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

/** Saved in the chain of account events when every event from before the seals got one. */
export const sealedOld = 'audit.sealed_old';
/** Account events are removed only after that, so a start other than the first one says it too. */
export const oldWereSealed = async (db: Db): Promise<boolean> =>
  (
    await db.$queryRaw<{ done: boolean }[]>`
      select exists (select from security_event where kind = ${sealedOld})
        or exists (select from security_event_start) as done`
  )[0]!.done;

// ---------- Another key ----------

export type TakenOver = 'nothing' | 'already' | 'done' | 'other key' | 'lost';

/**
 * Seals the end of a chain, and its start, with the key in use, so that the trail goes on. From
 * then on nobody can add to it or change what is in it with the old key, because the last old seal
 * is covered by the new one. A problem in the chain stays visible: the end is kept as it is.
 *
 * It trusts whoever knows `from`, so only a person may ask for it, never the running API.
 * `lost`: goes on without the old key. The next event then says for ever that nothing proves the
 * end before it.
 */
export async function takeOver(
  db: Db,
  key: SealKey,
  from: SealKey | undefined,
  chain: ChainOf,
  { lost = false } = {},
): Promise<TakenOver> {
  const end = await lockEnd(db, chain);
  if (!end) return 'nothing';
  const id = chain ?? accountChain;
  const known = from && end.keyId === from.id;
  if (end.keyId !== key.id && !known && !lost) return 'other key';

  if (!chain) {
    const [start] = await db.$queryRaw<End[]>`select ${endIs} from security_event_start`;
    // One that is wrong stays wrong.
    if (start && from && isGenuineStart(from, start))
      await db.$executeRaw`update security_event_start set key_id = ${key.id},
        seal = ${sealOfStart(key, start.number, start.lastSeal)}`;
  }
  if (end.keyId === key.id) return 'already';
  const seal =
    known && isGenuine(from, chain, end)
      ? sealOfEnd(key, chain, end.number, end.lastSeal)
      : end.seal;
  await db.$executeRaw`
    update audit_chain set key_id = ${key.id}, seal = ${seal} where id = ${id}::uuid`;
  return known ? 'done' : 'lost';
}

/** How many chains end with a seal of each key, over all organizations. */
export const endsByKey = (db: Db) =>
  db.$queryRaw<{ keyId: string; amount: number }[]>`
    select key_id as "keyId", amount from chain_ends_by_key()`;
/** How many events each key sealed. */
export const sealsByKey = (db: Db) =>
  db.$queryRaw<{ keyId: string; accounts: number; organizations: number }[]>`
    select key_id as "keyId", accounts, organizations from seals_by_key()`;
