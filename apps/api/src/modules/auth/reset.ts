import type { AccountDb } from '@sentineldesk/database';
import { issueToken } from './one-time';

export const issueResetToken = (db: AccountDb, userId: string) =>
  issueToken(db, userId, 'password_reset');

/** After the #, so browsers never send the token to a server and it stays out of logs. */
export const resetLink = (webOrigin: string, token: string) => `${webOrigin}/reset#${token}`;
