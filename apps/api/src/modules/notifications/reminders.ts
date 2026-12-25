import type { Database, TenantDb } from '@sentineldesk/database';
import type { Logger } from 'pino';
import { describeError } from '../../core/app';
import { todayIn } from '../../core/dates';
import * as repo from './repository';

const keepFor = 90 * 86_400_000;

/** Each batch is saved on its own, so that a large amount is never lost to the time limit. */
async function untilDone(oneBatch: () => Promise<number>, signal?: AbortSignal): Promise<number> {
  let total = 0;
  while (!signal?.aborted) {
    const count = await oneBatch();
    total += count;
    // Fewer can also mean that another process is sending the rest. The next run looks again.
    if (count < repo.batch) break;
  }
  return total;
}

/** One organization's problem never stops the rest. Returns how many rows the work was about. */
async function forEach(
  db: Database,
  log: Logger,
  signal: AbortSignal | undefined,
  oneBatch: (t: TenantDb, organization: { id: string; timeZone: string }) => Promise<number>,
): Promise<number> {
  const organizations = await db.forPlatform((t) =>
    t.organization.findMany({
      where: { status: 'active' },
      select: { id: true, timeZone: true },
    }),
  );
  let total = 0;
  for (const organization of organizations) {
    const { id } = organization;
    try {
      total += await untilDone(
        () => db.forOrganization(id, (t) => oneBatch(t, organization)),
        signal,
      );
    } catch (error) {
      log.error({ organizationId: id, error: describeError(error) }, 'reminders failed');
    }
  }
  return total;
}

/**
 * Tells owners about tasks and findings that end or are due soon, or are late. Safe to run at any
 * time, twice, or in two processes at once.
 */
export const sendReminders = (db: Database, log: Logger, now = new Date(), signal?: AbortSignal) =>
  forEach(db, log, signal, (t, { id, timeZone }) =>
    repo.createReminders(t, id, todayIn(timeZone, now)),
  );

export const removeOldNotifications = (
  db: Database,
  log: Logger,
  now = new Date(),
  signal?: AbortSignal,
) => {
  const old = new Date(now.getTime() - keepFor);
  return forEach(db, log, signal, (t, { id }) => repo.removeOld(t, id, old));
};

/** Old ones can wait an hour: looking for them reads far more than looking for new reminders. */
const cleanEvery = 60 * 60_000;

/** Runs now and then every minute, never two at once. Returns a function that stops it. */
export function startReminders(db: Database, log: Logger, every = 60_000) {
  const stop = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void>;
  let cleanedAt = -Infinity;
  const run = async () => {
    const now = new Date();
    try {
      const sent = await sendReminders(db, log, now, stop.signal);
      if (sent) log.info({ sent }, 'reminders sent');
      if (now.getTime() - cleanedAt >= cleanEvery) {
        await removeOldNotifications(db, log, now, stop.signal);
        cleanedAt = now.getTime();
      }
    } catch (error) {
      log.error({ error: describeError(error) }, 'reminders failed');
    }
    if (!stop.signal.aborted) timer = setTimeout(start, every);
  };
  const start = () => {
    running = run();
  };
  start();
  return async () => {
    stop.abort();
    clearTimeout(timer);
    await running;
  };
}
