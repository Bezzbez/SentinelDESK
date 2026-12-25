import type { Database } from '@sentineldesk/database';
import type { Logger } from 'pino';
import { describeError } from '../../core/app';
import { todayIn } from '../../core/dates';
import * as repo from './repository';

const keepFor = 90 * 86_400_000;

/**
 * Tells owners about tasks that end soon or are late, and removes old notifications. Safe to run
 * at any time, twice, or in two processes at once. One organization's problem never stops the rest.
 */
export async function sendReminders(db: Database, log: Logger, now = new Date()): Promise<number> {
  const organizations = await db.forPlatform((t) =>
    t.organization.findMany({
      where: { status: 'active' },
      select: { id: true, timeZone: true },
    }),
  );
  let sent = 0;
  for (const { id, timeZone } of organizations)
    try {
      sent += await db.forOrganization(id, async (t) => {
        await repo.removeOld(t, id, new Date(now.getTime() - keepFor));
        return repo.createReminders(t, id, todayIn(timeZone, now));
      });
    } catch (error) {
      log.error({ organizationId: id, error: describeError(error) }, 'reminders failed');
    }
  return sent;
}

/** Runs now and then every 10 minutes, never two at once. Returns a function that stops it. */
export function startReminders(db: Database, log: Logger, every = 10 * 60_000) {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void>;
  const run = async () => {
    try {
      const sent = await sendReminders(db, log);
      if (sent) log.info({ sent }, 'reminders sent');
    } catch (error) {
      log.error({ error: describeError(error) }, 'reminders failed');
    }
    if (!stopped) timer = setTimeout(start, every);
  };
  const start = () => {
    running = run();
  };
  start();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
