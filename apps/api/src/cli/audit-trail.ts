import {
  type ChainOf,
  checkSeal,
  type Database,
  findUnsealed,
  readChainEnd,
  readSeals,
  saveSecurityEvent,
  sealEvents,
  type SealKey,
  type SealRow,
} from '@sentineldesk/database';

/** Saved in the chain of account events when every older event has its seal. */
const sealedOld = 'audit.sealed_old';
export const batch = 500;

type Read = Parameters<Database['forAccountTrail']>[0] extends (db: infer Db) => unknown
  ? <T>(run: (db: Db) => Promise<T>) => Promise<T>
  : never;
/** Small transactions, so that checking a long trail never runs into the time limit. */
const readerOf =
  (db: Database, chain: ChainOf): Read =>
  (run) =>
    chain ? db.forOrganization(chain, run) : db.forAccountTrail(run);

const listChains = async (db: Database): Promise<ChainOf[]> => {
  const organizations = await db.forPlatform((t) =>
    t.organization.findMany({ select: { id: true }, orderBy: { id: 'asc' } }),
  );
  // Account events first: they say whether older events were already sealed.
  return [null, ...organizations.map(({ id }) => id)];
};

// ---------- Checking ----------

export interface Report {
  chain: ChainOf;
  /** Events whose seal is right, up to the first problem. */
  checked: number;
  /** Those among them that were sealed long after they happened. */
  later: number;
  /** Only ids, numbers and times. */
  problem: string | null;
}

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
      return `${about(row)} was sealed with another key, ${/^[0-9a-f]{1,16}$/.test(row.keyId) ? row.keyId : 'without a proper name'}. Check it with the SECRET_KEY of that time.`;
    case 'other format':
      return `${about(row)} has a seal of an unknown kind.`;
  }
}

/** What every whole trail holds, so that one that was emptied and started again is noticed. */
const isStart = (chain: ChainOf, row: SealRow) =>
  chain ? row.action === 'organization.created' : row.action === sealedOld;

/** Follows one chain from its first event to its end, a batch at a time. */
export async function verifyChain(db: Database, key: SealKey, chain: ChainOf): Promise<Report> {
  const read = readerOf(db, chain);
  const report: Report = { chain, checked: 0, later: 0, problem: null };
  const stop = (problem: string): Report => ({ ...report, problem });
  let before: Uint8Array | null = null;
  let started = false;
  let expected = 0;

  for (;;) {
    const rows: SealRow[] = await read((t) => readSeals(t, chain, report.checked, batch));
    for (const row of rows) {
      const next = report.checked + 1;
      if (row.number !== next) return stop(`Event number ${next} is missing, and so is its seal.`);
      const problem = problemIn(checkSeal(key, chain, before, row), row);
      if (problem) return stop(problem);
      before = row.seal;
      report.checked = next;
      if (row.later) report.later += 1;
      started ||= isStart(chain, row);
    }
    if (rows.length === batch) continue;

    // Read after the seals: events may have been added meanwhile, but never taken away.
    const end = await read((t) => readChainEnd(t, key, chain));
    if (!end && !report.checked) break;
    if (!end?.genuine)
      return stop(`The record of where the trail ends, after number ${report.checked}, is wrong.`);
    if (end.number === report.checked) break;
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
  key: SealKey,
  tell: (report: Report) => void,
): Promise<boolean> {
  let whole = true;
  for (const chain of await listChains(db)) {
    const report = await verifyChain(db, key, chain);
    whole &&= report.problem === null;
    tell(report);
  }
  return whole;
}

// ---------- Events from before the seals ----------

const oldWasSealed = (db: Database) =>
  db.forAccountTrail((t) => t.securityEvent.count({ where: { kind: sealedOld } }));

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
  if (await oldWasSealed(db)) return { already: true, sealed: 0 };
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
