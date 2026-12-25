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

/**
 * Tells owners about tasks that end soon or are late, and removes old notifications. Safe to run
 * at any time, twice, or in two processes at once. One organization's problem never stops the rest.
 */
export async function sendReminders(
  db: Database,
  log: Logger,
  now = new Date(),
  signal?: AbortSignal,
): Promise<number> {
  const organizations = await db.forPlatform((t) =>
    t.organization.findMany({
      where: { status: 'active' },
      select: { id: true, timeZone: true },
    }),
  );
  let sent = 0;
  const old = new Date(now.getTime() - keepFor);
  for (const { id, timeZone } of organizations) {
    const inBatches = (work: (t: TenantDb) => Promise<number>) =>
      untilDone(() => db.forOrganization(id, work), signal);
    try {
      await inBatches((t) => repo.removeOld(t, id, old));
      sent += await inBatches((t) => repo.createReminders(t, id, todayIn(timeZone, now)));
    } catch (error) {
      log.error({ organizationId: id, error: describeError(error) }, 'reminders failed');
    }
  }
  return sent;
}

/** Runs now and then every 10 minutes, never two at once. Returns a function that stops it. */
export function startReminders(db: Database, log: Logger, every = 10 * 60_000) {
  const stop = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void>;
  const run = async () => {
    try {
      const sent = await sendReminders(db, log, new Date(), stop.signal);
      if (sent) log.info({ sent }, 'reminders sent');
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
