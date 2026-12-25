import type { AccountDb } from '@sentineldesk/database';
import { Secret, TOTP } from 'otpauth';
import { seal, unseal } from '../../core/crypto';
import { conflict } from '../../core/errors';

const period = 30;
const authenticator = (secret: string, label = '') =>
  new TOTP({
    issuer: 'SentinelDesk',
    label,
    algorithm: 'SHA1',
    digits: 6,
    period,
    secret: Secret.fromBase32(secret),
  });

export const alreadySetUp = () =>
  conflict(
    'ALREADY_SET_UP',
    'An authenticator app is already set up for this account. Sign in with its code.',
  );

/** The time step this code belongs to, or null. One step either side allows for clock drift. */
function stepOf(secret: string, code: string): bigint | null {
  const timestamp = Date.now();
  const drift = authenticator(secret).validate({ token: code, timestamp, window: 1 });
  return drift === null ? null : BigInt(Math.floor(timestamp / 1000 / period) + drift);
}

/** Saves a new unconfirmed secret. The database condition keeps a confirmed one from being replaced. */
export async function startAuthenticator(
  db: AccountDb,
  key: Buffer,
  user: { id: string; email: string },
) {
  const secret = new Secret({ size: 20 }).base32;
  const sealed = seal(key, secret, user.id);
  const { count: created } = await db.totpCredential.createMany({
    data: [{ userId: user.id, secret: sealed }],
    skipDuplicates: true,
  });
  if (!created) {
    const { count: replaced } = await db.totpCredential.updateMany({
      where: { userId: user.id, confirmedAt: null },
      data: { secret: sealed },
    });
    if (!replaced) throw alreadySetUp();
  }
  return { secret, uri: authenticator(secret, user.email).toString() };
}

/** Confirms the secret this code was made with. False means the code is wrong. */
export async function confirmAuthenticator(
  db: AccountDb,
  key: Buffer,
  userId: string,
  code: string,
): Promise<boolean> {
  const found = await db.totpCredential.findUnique({ where: { userId } });
  if (!found)
    throw conflict('START_SETUP_FIRST', 'Add the account to your authenticator app first.');
  if (found.confirmedAt) throw alreadySetUp();
  const step = stepOf(unseal(key, found.secret, userId), code);
  if (step === null) return false;
  const { count } = await db.totpCredential.updateMany({
    where: { userId, confirmedAt: null, secret: found.secret },
    data: { confirmedAt: new Date(), lastUsedStep: step },
  });
  if (!count) throw alreadySetUp();
  return true;
}

/** Each step works once: of two requests with the same code, only one moves lastUsedStep forward. */
export async function redeemAppCode(
  db: AccountDb,
  key: Buffer,
  userId: string,
  code: string,
): Promise<boolean> {
  const found = await db.totpCredential.findUnique({ where: { userId } });
  if (!found?.confirmedAt) return false;
  const step = stepOf(unseal(key, found.secret, userId), code);
  if (step === null) return false;
  const { count } = await db.totpCredential.updateMany({
    where: { userId, lastUsedStep: { lt: step } },
    data: { lastUsedStep: step },
  });
  return count === 1;
}

/** How long someone has to scan the new code and type what the app shows. */
const changeTime = 10 * 60_000;

/** Prepares another app next to the one in use, which goes on working. */
export async function startNextAuthenticator(
  db: AccountDb,
  key: Buffer,
  user: { id: string; email: string },
) {
  const secret = new Secret({ size: 20 }).base32;
  await db.totpCredential.update({
    where: { userId: user.id, confirmedAt: { not: null } },
    data: { nextSecret: seal(key, secret, user.id), nextUntil: new Date(Date.now() + changeTime) },
  });
  return { secret, uri: authenticator(secret, user.email).toString() };
}

/** Puts the prepared app in the place of the old one. False means the code is wrong. */
export async function confirmNextAuthenticator(
  db: AccountDb,
  key: Buffer,
  userId: string,
  code: string,
): Promise<boolean> {
  const found = await db.totpCredential.findUnique({ where: { userId } });
  if (!found?.nextSecret || !found.nextUntil || found.nextUntil <= new Date())
    throw conflict('START_AGAIN', 'This took too long. Start again with your password.');
  const step = stepOf(unseal(key, found.nextSecret, userId), code);
  if (step === null) return false;
  const { count } = await db.totpCredential.updateMany({
    where: { userId, nextSecret: found.nextSecret },
    data: {
      secret: found.nextSecret,
      confirmedAt: new Date(),
      lastUsedStep: step,
      nextSecret: null,
      nextUntil: null,
    },
  });
  return count === 1;
}
