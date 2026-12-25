import type { AccountDb, TokenPurpose } from '@sentineldesk/database';
import { hashToken, newToken } from '../../core/crypto';
import { invalid } from '../../core/errors';

export const lifetime = 10 * 60_000;

/** The same answer for every reason a link does not work. */
export const deadLink = () =>
  invalid('This link no longer works. Ask for a new one.', undefined, 'LINK_NOT_VALID');

/**
 * Returns the raw token. Only its hash is stored. Earlier ones keep working for their 10 minutes,
 * or a stranger could cancel the owner's by asking for another.
 */
export async function issueToken(
  db: AccountDb,
  userId: string,
  purpose: TokenPurpose,
  newEmail?: string,
): Promise<string> {
  const token = newToken();
  await db.oneTimeToken.create({
    data: {
      userId,
      purpose,
      newEmail,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + lifetime),
    },
  });
  return token;
}

/** The token with its owner while it still works, without using it up. */
export async function findToken(db: AccountDb, token: string, purpose: TokenPurpose) {
  const found = await db.oneTimeToken.findUnique({
    where: { tokenHash: hashToken(token), purpose },
    include: { user: { include: { totp: { select: { confirmedAt: true } } } } },
  });
  if (!found || found.usedAt || found.expiresAt <= new Date()) return null;
  return found.user.status === 'active' ? found : null;
}

/** False when it does not work for this person and purpose. Of parallel requests, one gets true. */
export async function useUp(db: AccountDb, token: string, purpose: TokenPurpose, userId: string) {
  const { count } = await db.oneTimeToken.updateMany({
    where: {
      tokenHash: hashToken(token),
      purpose,
      userId,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { usedAt: new Date() },
  });
  return count === 1;
}

/** Makes every unused link and proof of this person stop working. */
export const cancelTokens = (db: AccountDb, userId: string) =>
  db.oneTimeToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
