import type { SessionStage } from '@sentineldesk/contracts';
import type { AccountDb } from '@sentineldesk/database';
import { signedOut } from '../../core/errors';
import type { CurrentSession } from '../../core/route';
import { startSession } from '../../core/sessions';

/**
 * Makes changes to one person's sessions happen one after another. Without it, a password
 * reset could miss a session that another request is creating at the same moment.
 */
export async function lockPerson(db: AccountDb, userId: string) {
  const { count } = await db.user.updateMany({
    where: { id: userId, status: 'active' },
    data: { updatedAt: new Date() },
  });
  if (!count) throw signedOut();
}

/** Ends the session in hand and returns the token of a new one. Call inside a transaction. */
export async function replaceSession(
  db: AccountDb,
  session: CurrentSession,
  stage: SessionStage,
  userAgent: string,
): Promise<string> {
  await lockPerson(db, session.user.id);
  const { count } = await db.session.updateMany({
    where: { id: session.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (!count) throw signedOut();
  return startSession(db, session.user.id, stage, userAgent);
}
