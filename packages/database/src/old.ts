import {
  checkSeal,
  type Db,
  oldWereSealed,
  readSeals,
  readStart,
  type SealKeys,
  sealOfStart,
} from './seal';

/**
 * Removes what was kept long enough. How long that is, is decided by the database alone: see
 * kept_since() in migration 0015. Each function removes at most `most` rows and returns how many.
 */
const amountOf = (rows: { amount: number }[]) => rows[0]?.amount ?? 0;

export const removeOldSessions = async (db: Db, most: number) =>
  amountOf(await db.$queryRaw`select remove_old_sessions(${most}::int) as amount`);

export const removeOldTokens = async (db: Db, most: number) =>
  amountOf(await db.$queryRaw`select remove_old_tokens(${most}::int) as amount`);

/** The transaction must be bound to the organization. */
export const removeOldInvitations = (db: Db, organizationId: string, most: number) =>
  db.$executeRaw`
    delete from invitation where id in (
      select id from invitation
      where organization_id = ${organizationId}::uuid and expires_at < kept_since('invitation')
      order by expires_at limit ${most})`;

/**
 * Takes the oldest account events off the start of their chain and seals where the rest begins. It
 * checks them first: a chain that someone changed is evidence, so nothing of it is removed.
 */
export async function removeOldSecurityEvents(
  db: Db,
  keys: SealKeys,
  most: number,
): Promise<{ removed: number; problem: boolean }> {
  const [key] = keys;
  const problem = { removed: 0, problem: true };
  // The same lock as in the database function. Whoever has it is doing this work already.
  const [lock] = await db.$queryRaw<{ mine: boolean }[]>`
    select pg_try_advisory_xact_lock(hashtextextended('security_event_start', 0)) as mine`;
  if (!lock!.mine) return { removed: 0, problem: false };
  const start = await readStart(db, key);
  if (start && !start.genuine) return problem;
  // The start of the chain would no longer tell whether this was ever done.
  if (!(await oldWereSealed(db))) return { removed: 0, problem: false };
  const from = start?.number ?? 0;
  const [limit] = await db.$queryRaw<
    { since: Date }[]
  >`select kept_since('security_event') as since`;

  // One more than will go: the seal of the first that stays covers all those before it.
  const rows = await readSeals(db, null, from, most + 1);
  let before = start?.lastSeal ?? null;
  let old: { number: number; seal: Uint8Array } | null = null;
  for (const [index, row] of rows.entries()) {
    if (row.number !== from + index + 1 || row.afterBreak) return problem;
    if (checkSeal(keys, null, before, row) !== 'ok') return problem;
    if (index === rows.length - 1 || !row.at || row.at >= limit!.since) break;
    old = row;
    before = row.seal;
  }
  if (!old) return { removed: 0, problem: false };
  const mark = sealOfStart(key, old.number, old.seal);
  const removed = amountOf(
    await db.$queryRaw`
      select remove_old_security_events(${from}::int, ${old.number}::int, ${key.id}, ${mark}) as amount`,
  );
  return { removed, problem: false };
}
