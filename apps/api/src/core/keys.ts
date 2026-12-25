import { type Database, endsByKey } from '@sentineldesk/database';
import type { Logger } from 'pino';
import { describeError } from './app';
import { keyId, type Keys } from './crypto';

/**
 * Stops the start when the audit trail was sealed with another key: every change would fail, because
 * nothing may be added after such a seal. When the database cannot be asked, the API starts anyway
 * and refuses the changes one by one.
 */
export async function checkKeysAtStart(db: Database, keys: Keys, log: Logger): Promise<boolean> {
  try {
    const current = keyId(keys.SECRET_KEY);
    const others = (await db.forAccountTrail(endsByKey)).filter((end) => end.keyId !== current);
    if (!others.length) return true;
    log.fatal(
      { current, others },
      'the audit trail was sealed with another key: see "Change the key" in docs/deployment.md',
    );
    return false;
  } catch (error) {
    log.error({ error: describeError(error) }, 'could not check the keys');
    return true;
  }
}
