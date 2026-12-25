import type { SessionStage } from '@sentineldesk/contracts';
import type { AccountDb } from '@sentineldesk/database';
import { hashToken, newToken } from './crypto';
import type { CurrentSession } from './route';

const minutes = (n: number) => n * 60_000;
export const sessionRules = {
  idle: minutes(60),
  total: minutes(24 * 60),
  /** Time to enter the code or add an authenticator app. */
  unfinished: minutes(10),
  most: 10,
};

/**
 * Creates a session and returns the token for the cookie. The eleventh full one ends the oldest.
 * Unfinished ones do not count: with only the password, nobody can push the owner out.
 */
export async function startSession(
  db: AccountDb,
  userId: string,
  stage: SessionStage,
  userAgent: string,
  { emailProven = false } = {},
): Promise<string> {
  const token = newToken();
  const now = Date.now();
  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      stage,
      userAgent: userAgent.slice(0, 300),
      emailProvenAt: emailProven ? new Date(now) : null,
      expiresAt: new Date(now + (stage === 'full' ? sessionRules.total : sessionRules.unfinished)),
    },
  });
  if (stage !== 'full') return token;
  const extra = await db.session.findMany({
    where: { userId, stage: 'full', revokedAt: null, expiresAt: { gt: new Date(now) } },
    orderBy: { createdAt: 'desc' },
    skip: sessionRules.most,
    select: { id: true },
  });
  if (extra.length) await endSessions(db, userId, { ids: extra.map((s) => s.id) });
  return token;
}

/** Ends a person's sessions: the listed ones, or all, optionally keeping one. */
export async function endSessions(
  db: AccountDb,
  userId: string,
  which: { ids?: string[]; except?: string } = {},
) {
  await db.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      id: { ...(which.ids && { in: which.ids }), ...(which.except && { not: which.except }) },
    },
    data: { revokedAt: new Date() },
  });
}

/** Marks a session at the setup step, which starts its time again. False if there is none. */
export async function proveEmail(db: AccountDb, id: string): Promise<boolean> {
  const now = Date.now();
  const { count } = await db.session.updateMany({
    where: { id, stage: 'setup', revokedAt: null },
    data: { emailProvenAt: new Date(now), expiresAt: new Date(now + sessionRules.unfinished) },
  });
  return count === 1;
}

/** `background` checks the session without counting as use, so that a timer cannot keep it alive. */
export async function findSession(
  db: AccountDb,
  token: string,
  { background = false } = {},
): Promise<CurrentSession | null> {
  const now = new Date();
  const found = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!found || found.revokedAt || found.expiresAt <= now) return null;
  if (now.getTime() - found.lastUsedAt.getTime() > sessionRules.idle) return null;
  if (found.user.status !== 'active') {
    await endSessions(db, found.userId);
    return null;
  }
  // Once a minute is precise enough and saves a write on every request.
  if (!background && now.getTime() - found.lastUsedAt.getTime() > minutes(1))
    await db.session.update({ where: { id: found.id }, data: { lastUsedAt: now } });
  const { id, name, email, isPlatformAdmin } = found.user;
  return {
    id: found.id,
    stage: found.stage,
    emailProven: found.emailProvenAt !== null,
    user: { id, name, email, isPlatformAdmin },
  };
}
