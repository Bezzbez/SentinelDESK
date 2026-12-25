import type { auth, SessionStage } from '@sentineldesk/contracts';
import type { AccountDb } from '@sentineldesk/database';
import type { Keys } from '../../core/crypto';
import { conflict, invalid } from '../../core/errors';
import type { WithSession } from '../../core/route';
import { endSessions } from '../../core/sessions';
import { requireProof } from './email-proof';
import { cancelTokens } from './one-time';
import { factorAddedMail, wrongCodesMail } from './person';
import { newRecoveryCodes, redeemRecoveryCode, saveRecoveryCodes } from './recovery-codes';
import { lockPerson, replaceSession } from './replace-session';
import { confirmAuthenticator, redeemAppCode, startAuthenticator } from './totp';

export const wrongCode = (message: string) => invalid(message, { code: message }, 'WRONG_CODE');

type Tries = Pick<WithSession<unknown>, 'limits' | 'session'>;
/** Counted before the code is checked, so parallel guesses cannot slip past the limit. */
export async function countTry({ limits, session }: Tries) {
  const left = await limits.use('code', session.user.id);
  const leftToday = await limits.use('codeDay', session.user.id);
  return Math.min(left, leftToday);
}

export async function forgetTries({ limits, session }: Tries) {
  await limits.clear('code', session.user.id);
  // Earlier wrong codes stay counted for the day: the owner signing in must not help a guesser.
  await limits.giveBack('codeDay', session.user.id);
}

export async function startSetup({ db, config, session }: WithSession<typeof auth.startSetup>) {
  requireProof(session);
  return startAuthenticator(db.accounts, config, session.user);
}

export async function confirmSetup(ctx: WithSession<typeof auth.confirmSetup>) {
  const { db, config, session, body, security, mail } = ctx;
  requireProof(session);
  const userId = session.user.id;
  await countTry(ctx);
  const recovery = await newRecoveryCodes(userId);

  const token = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, userId);
    if (!(await confirmAuthenticator(tx, config, userId, body.code))) return null;
    await saveRecoveryCodes(tx, userId, recovery.hashes);
    // Others are still waiting at setup, where there is nothing left to do.
    await endSessions(tx, userId, { except: session.id });
    await cancelTokens(tx, userId);
    return replaceSession(tx, session, 'full', ctx.userAgent);
  });
  if (!token) {
    await security('code_failed', userId);
    throw wrongCode('That code did not work. Enter the newest code from your app.');
  }
  await forgetTries(ctx);
  await security('factor_added', userId);
  await security('sign_in', userId);
  ctx.after(() => mail(factorAddedMail(session.user.email, config.WEB_ORIGIN)));
  ctx.setSession(token);
  return { recoveryCodes: recovery.codes };
}

/** From the app or from the list of recovery codes. Either one works once. */
function readCode(typed: string, userId: string, keys: Keys) {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  const fromApp = /^\d{6}$/.test(code);
  return {
    fromApp,
    redeem: (tx: AccountDb) =>
      fromApp ? redeemAppCode(tx, keys, userId, code) : redeemRecoveryCode(tx, userId, code),
  };
}

export async function verifyCode(ctx: WithSession<typeof auth.verifyCode>) {
  const { db, config, session, security, mail } = ctx;
  if (session.stage !== 'code')
    throw conflict(
      'CODE_NOT_NEEDED',
      'You do not need a code right now. Reload the page to continue.',
    );
  const userId = session.user.id;
  const left = await countTry(ctx);

  const { fromApp, redeem } = readCode(ctx.body.code, userId, config);
  const token = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, userId);
    return (await redeem(tx)) ? replaceSession(tx, session, 'full', ctx.userAgent) : null;
  });
  if (!token) {
    await security('code_failed', userId);
    if (left === 0) ctx.warn(() => mail(wrongCodesMail(session.user.email, config.WEB_ORIGIN)));
    throw wrongCode(
      'That code did not work. Enter a new code from your app, or an unused recovery code.',
    );
  }
  await forgetTries(ctx);
  if (!fromApp) await security('recovery_code_used', userId);
  await security('sign_in', userId);
  ctx.setSession(token);
  const stage: SessionStage = 'full';
  return { stage };
}

/**
 * Asks someone who is signed in for a code again, before they change how they sign in. `change`
 * runs in the same transaction, so that a code is never used up for nothing.
 */
export async function withCode<Result>(
  ctx: Omit<WithSession<unknown>, 'body'> & { body: { code: string } },
  change: (tx: AccountDb) => Promise<Result>,
): Promise<Result> {
  const { db, config, session, security, body } = ctx;
  const userId = session.user.id;
  await countTry(ctx);
  const { fromApp, redeem } = readCode(body.code, userId, config);
  const done = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, userId);
    return (await redeem(tx)) ? { result: await change(tx) } : null;
  });
  if (!done) {
    await security('code_failed', userId);
    throw wrongCode('That code did not work. Enter a new one, or an unused recovery code.');
  }
  await forgetTries(ctx);
  if (!fromApp) await security('recovery_code_used', userId);
  return done.result;
}
