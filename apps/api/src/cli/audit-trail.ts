import {
  type ChainOf,
  checkSeal,
  type Database,
  findUnsealed,
  oldWereSealed,
  readChainEnd,
  readSeals,
  readStart,
  saveSecurityEvent,
  sealedOld,
  sealEvents,
  type SealKey,
  type SealKeys,
  type SealRow,
} from '@sentineldesk/database';

export const batch = 500;

type Read = Parameters<Database['forAccountTrail']>[0] extends (db: infer Db) => unknown
  ? <T>(run: (db: Db) => Promise<T>) => Promise<T>
  : never;
/** Small transactions, so that checking a long trail never runs into the time limit. */
const readerOf =
  (db: Database, chain: ChainOf): Read =>
  (run) =>
    chain ? db.forOrganization(chain, run) : db.forAccountTrail(run);

export const listChains = async (db: Database): Promise<ChainOf[]> => {
  const organizations = await db.forPlatform((t) =>
    t.organization.findMany({ select: { id: true }, orderBy: { id: 'asc' } }),
  );
  // Account events first: they say whether older events were already sealed.
  return [null, ...organizations.map(({ id }) => id)];
};

// ---------- Checking ----------

export interface Report {
  chain: ChainOf;
  /** The number of the last event whose seal is right, up to the first problem. */
  checked: number;
  /** How many events at the start were removed because they were old enough. */
  removed: number;
  /** Those among them that were sealed long after they happened. */
  later: number;
  /** Only ids, numbers and times. */
  problem: string | null;
}

const nameOfKey = (id: string) => (/^[0-9a-f]{1,16}$/.test(id) ? id : 'without a proper name');
/** An impossible time can only have been written in the database itself. */
const timeOf = (at: Date | null) =>
  at && !Number.isNaN(at.getTime()) ? at.toISOString() : 'no time';
const about = ({ number, eventId, at }: SealRow) =>
  `Event number ${number} (${eventId}, ${timeOf(at)})`;

function problemIn(result: ReturnType<typeof checkSeal>, row: SealRow): string | null {
  switch (result) {
    case 'ok':
      return row.afterBreak
        ? `${about(row)} was the first after the end of the trail had been changed directly in the database. Events before it may have been removed.`
        : null;
    case 'no event':
      return `Event number ${row.number} (${row.eventId}) was removed.`;
    case 'changed':
      return `${about(row)} does not match its seal. The event was changed or moved.`;
    case 'other key':
      return `${about(row)} was sealed with another key, ${nameOfKey(row.keyId)}. Check it with the SECRET_KEY of that time, as one of the OLD_SECRET_KEYS.`;
    case 'other format':
      return `${about(row)} has a seal of an unknown kind.`;
  }
}

const replacedEnd = (id: string) =>
  `The trail ends with a seal of the replaced key ${id}. If the key was changed just now, run "pnpm keys:take-over". If this is a copy from before the change, check it with "--key ${id}". Otherwise someone who knows the replaced key may have changed it.`;
const wrongStart = ({ keyId }: { keyId: string }, keys: SealKeys) =>
  keys.slice(1).some(({ id }) => id === keyId)
    ? replacedEnd(keyId)
    : 'The record of which old events were removed is wrong.';

/** What every whole trail holds, so that one that was emptied and started again is noticed. */
const isStart = (chain: ChainOf, row: SealRow) =>
  chain ? row.action === 'organization.created' : row.action === sealedOld;

/**
 * Follows one chain from its first event to its end, a batch at a time. Whoever knows a replaced key
 * can make seals with it, but not the one that covers them: the end, and the first event after the
 * change, are sealed with a newer key.
 */
export async function verifyChain(db: Database, keys: SealKeys, chain: ChainOf): Promise<Report> {
  const read = readerOf(db, chain);
  const [key] = keys;
  const report: Report = { chain, checked: 0, removed: 0, later: 0, problem: null };
  const stop = (problem: string): Report => ({ ...report, problem });
  let before: Uint8Array | null = null;
  let started = false;
  let expected = 0;
  /** The place of the key among all of them. It can only get newer. */
  let age = keys.length;

  for (;;) {
    const rows: SealRow[] = await read((t) => readSeals(t, chain, report.checked, batch));
    if (!chain && (!report.checked || rows[0]?.number !== report.checked + 1)) {
      // Old account events are removed from the start, maybe since the last batch.
      const start = await read((t) => readStart(t, key));
      if (start && !start.genuine) return stop(wrongStart(start, keys));
      if (start && start.number > report.checked) {
        const [first] = await read((t) => readSeals(t, chain, 0, 1));
        if (first && first.number <= start.number)
          return stop(`Event number ${first.number} was removed long ago, but is there again.`);
        report.checked = report.removed = start.number;
        before = start.lastSeal;
        // They are removed only once the older ones had their seals.
        started = true;
        continue;
      }
    }
    for (const row of rows) {
      const next = report.checked + 1;
      if (row.number !== next) return stop(`Event number ${next} is missing, and so is its seal.`);
      const problem = problemIn(checkSeal(keys, chain, before, row), row);
      if (problem) return stop(problem);
      const itsAge = keys.findIndex(({ id }) => id === row.keyId);
      if (itsAge > age)
        return stop(`${about(row)} was sealed with a key that had already been replaced.`);
      age = itsAge;
      before = row.seal;
      report.checked = next;
      if (row.later) report.later += 1;
      started ||= isStart(chain, row);
    }
    if (rows.length === batch) continue;

    // Read after the seals: events may have been added meanwhile, but never taken away.
    const end = await read((t) => readChainEnd(t, key, chain));
    if (!end && !report.checked) break;
    if (end && !end.genuine && keys.slice(1).some(({ id }) => id === end.keyId))
      return stop(replacedEnd(end.keyId));
    if (!end?.genuine)
      return stop(`The record of where the trail ends, after number ${report.checked}, is wrong.`);
    if (end.number === report.checked) {
      // Without this, a replaced key would be enough to write everything before the end again.
      if (!before || !Buffer.from(before).equals(end.lastSeal))
        return stop(
          `The trail does not end with the event that number ${end.number} was. Someone who knows a replaced key may have changed what was sealed with it.`,
        );
      break;
    }
    if (end.number < report.checked)
      return stop(
        `The trail should end at number ${end.number}, but has ${report.checked} events.`,
      );
    if (expected && !rows.length)
      return stop(
        `The trail should have ${end.number} events, but ends after number ${report.checked}.`,
      );
    expected = end.number;
  }

  const [extra] = await read((t) => findUnsealed(t, chain, null, 1));
  if (extra)
    return stop(
      `An event has no seal (${extra.id}, ${timeOf(extra.at)}). It was added directly in the database, or before seals existed and "pnpm audit:seal-old" has not run yet.`,
    );
  if (!started)
    return stop(
      chain
        ? 'The event that created this organization is missing, so the start of its trail was removed.'
        : '"pnpm audit:seal-old" has not run yet. If it has, the start of this trail was removed.',
    );
  return report;
}

/** Tells about each chain as soon as it is checked. */
export async function verifyTrail(
  db: Database,
  keys: SealKeys,
  tell: (report: Report) => void,
): Promise<boolean> {
  let whole = true;
  for (const chain of await listChains(db)) {
    const report = await verifyChain(db, keys, chain);
    whole &&= report.problem === null;
    tell(report);
  }
  return whole;
}

// ---------- Events from before the seals ----------

/**
 * Gives a seal to every event from before there were seals, marked as sealed later. Works once:
 * afterwards an event without a seal is a sign of tampering, which this must never hide. Each batch
 * is saved on its own, so it can be stopped and started again, also while the API runs.
 */
export async function sealOldEvents(
  db: Database,
  key: SealKey,
  size = batch,
): Promise<{ already: boolean; sealed: number }> {
  if (await db.forAccountTrail(oldWereSealed)) return { already: true, sealed: 0 };
  let sealed = 0;
  for (const chain of await listChains(db)) {
    const read = readerOf(db, chain);
    let after: { id: string; at: Date } | null = null;
    for (;;) {
      const rows: { id: string; at: Date }[] = await read(async (t) => {
        // Before the end of the chain, in the order of every other change.
        if (chain)
          await t.$queryRaw`select id from organization where id = ${chain}::uuid for key share`;
        const found = await findUnsealed(t, chain, after, size);
        const ids = found.map(({ id }) => id);
        if (ids.length) await sealEvents(t, key, chain, ids, { later: true });
        return found;
      });
      sealed += rows.length;
      if (rows.length < size) break;
      after = rows.at(-1)!;
    }
  }
  await db.forAccountTrail((t) =>
    saveSecurityEvent(t, { kind: sealedOld, requestId: 'command-line' }),
  );
  return { already: false, sealed };
}
