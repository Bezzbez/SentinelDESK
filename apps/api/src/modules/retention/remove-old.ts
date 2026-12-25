import {
  type Database,
  removeOldInvitations,
  removeOldSecurityEvents,
  removeOldSessions,
  removeOldTokens,
} from '@sentineldesk/database';
import type { Logger } from 'pino';
import { describeError } from '../../core/app';
import { untilDone } from '../../core/batches';
import { type Keys, sealKeysOf } from '../../core/crypto';

export const batch = 500;

/**
 * Removes what docs/security-records.md, "How long", says. The times are in the database, where the
 * API cannot change them. Counters of rate limits are not here: their library removes them an hour
 * after they end. Safe to run at any time, twice, or in two processes at once.
 */
export async function removeOldRecords(
  db: Database,
  keys: Keys,
  log: Logger,
  { size = batch, signal }: { size?: number; signal?: AbortSignal | undefined } = {},
) {
  /** One problem never stops the rest. */
  const count = async (what: string, oneBatch: () => Promise<number>, about = {}) => {
    try {
      return await untilDone(oneBatch, size, signal);
    } catch (error) {
      log.error({ what, ...about, error: describeError(error) }, 'old records not removed');
      return 0;
    }
  };

  const sessions = await count('sessions', () =>
    db.forAccountTrail((t) => removeOldSessions(t, size)),
  );
  const links = await count('links', () => db.forAccountTrail((t) => removeOldTokens(t, size)));

  const sealKeys = sealKeysOf(keys);
  const securityEvents = await count('security events', async () => {
    const { removed, problem } = await db.forAccountTrail((t) =>
      removeOldSecurityEvents(t, sealKeys, size),
    );
    if (problem)
      log.error(
        'old security events kept, because their trail is not whole: run pnpm audit:verify',
      );
    return removed;
  });

  let invitations = 0;
  // Suspended ones too: these addresses belong to people who never joined.
  const organizations = await db.forPlatform((t) =>
    t.organization.findMany({ select: { id: true } }),
  );
  for (const { id } of organizations)
    invitations += await count(
      'invitations',
      () => db.forOrganization(id, (t) => removeOldInvitations(t, id, size)),
      { organizationId: id },
    );

  const removed = { sessions, links, securityEvents, invitations };
  if (Object.values(removed).some(Boolean)) log.info(removed, 'old records removed');
  return removed;
}
