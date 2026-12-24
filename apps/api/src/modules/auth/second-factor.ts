import type { auth, SessionStage } from '@sentineldesk/contracts';
import { conflict, invalid } from '../../core/errors';
import type { CurrentSession, WithSession } from '../../core/route';
import { endSessions } from '../../core/sessions';
import { factorAddedMail, wrongCodesMail } from './person';
import { newRecoveryCodes, redeemRecoveryCode, saveRecoveryCodes } from './recovery-codes';
import { lockPerson, replaceSession } from './replace-session';
import { alreadySetUp, confirmAuthenticator, redeemAppCode, startAuthenticator } from './totp';

const wrongCode = (message: string) => invalid(message, { code: message }, 'WRONG_CODE');

type Tries = Pick<WithSession<unknown>, 'limits' | 'session'>;
/** Counted before the code is checked, so parallel guesses cannot slip past the limit. */
async function countTry({ limits, session }: Tries) {
  const left = await limits.use('code', session.user.id);
  const leftToday = await limits.use('codeDay', session.user.id);
  return Math.min(left, leftToday);
}

async function forgetTries({ limits, session }: Tries) {
  await limits.clear('code', session.user.id);
  // Earlier wrong codes stay counted for the day: the owner signing in must not help a guesser.
  await limits.giveBack('codeDay', session.user.id);
}

function requireSetup(session: CurrentSession) {
  if (session.stage !== 'setup') throw alreadySetUp();
}

export async function startSetup({ db, config, session }: WithSession<typeof auth.startSetup>) {
  requireSetup(session);
  return startAuthenticator(db.accounts, config.SECRET_KEY, session.user);
}

export async function confirmSetup(ctx: WithSession<typeof auth.confirmSetup>) {
  const { db, config, session, body, security, mail } = ctx;
  requireSetup(session);
  const userId = session.user.id;
  await countTry(ctx);
  const recovery = await newRecoveryCodes(userId);

  const token = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, userId);
    if (!(await confirmAuthenticator(tx, config.SECRET_KEY, userId, body.code))) return null;
    await saveRecoveryCodes(tx, userId, recovery.hashes);
    // Others are still waiting at setup, where there is nothing left to do.
    await endSessions(tx, userId, { except: session.id });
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

export async function verifyCode(ctx: WithSession<typeof auth.verifyCode>) {
  const { db, config, session, security, mail } = ctx;
  if (session.stage !== 'code')
    throw conflict(
      'CODE_NOT_NEEDED',
      'You do not need a code right now. Reload the page to continue.',
    );
  const userId = session.user.id;
  const left = await countTry(ctx);

  const code = ctx.body.code.toUpperCase().replace(/[\s-]/g, '');
  const fromApp = /^\d{6}$/.test(code);
  const token = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, userId);
    const accepted = fromApp
      ? await redeemAppCode(tx, config.SECRET_KEY, userId, code)
      : await redeemRecoveryCode(tx, userId, code);
    return accepted ? replaceSession(tx, session, 'full', ctx.userAgent) : null;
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
