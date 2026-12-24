import type { AccountDb } from '@sentineldesk/database';
import { hashToken, newToken } from '../../core/crypto';

const lifetime = 10 * 60_000;

/** Makes earlier unused links of this person stop working. */
export const cancelResetTokens = (db: AccountDb, userId: string) =>
  db.oneTimeToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });

/**
 * Returns the raw token for the email. Only its hash is stored. Earlier links keep working for
 * their 10 minutes, or a stranger could cancel the owner's by asking for another.
 */
export async function issueResetToken(db: AccountDb, userId: string): Promise<string> {
  const token = newToken();
  await db.oneTimeToken.create({
    data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + lifetime) },
  });
  return token;
}

/** After the #, so browsers never send the token to a server and it stays out of logs. */
export const resetLink = (webOrigin: string, token: string) => `${webOrigin}/reset#${token}`;
