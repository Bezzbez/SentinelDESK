import type { me } from '@sentineldesk/contracts';
import type { WithSession } from '../../core/route';
import { endSessions } from '../../core/sessions';
import { cancelTokens } from '../auth/one-time';
import { factorChangedMail } from '../auth/person';
import { newRecoveryCodes, saveRecoveryCodes } from '../auth/recovery-codes';
import { lockPerson, replaceSession } from '../auth/replace-session';
import { countTry, forgetTries, readCode, wrongCode } from '../auth/second-factor';
import { confirmNextAuthenticator, startNextAuthenticator } from '../auth/totp';
import { confirmPassword } from './service';

/** The password and a code, as when signing in: an open session alone must not be enough. */
export async function startAuthenticator(ctx: WithSession<typeof me.startAuthenticator>) {
  const { db, session, body, config, security } = ctx;
  const { user } = session;
  await confirmPassword(ctx, body.password, 'password');
  await countTry(ctx);
  const { fromApp, redeem } = readCode(body.code, user.id, config.SECRET_KEY);
  const next = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, user.id);
    return (await redeem(tx)) ? startNextAuthenticator(tx, config.SECRET_KEY, user) : null;
  });
  if (!next) {
    await security('code_failed', user.id);
    throw wrongCode('That code did not work. Enter a new one, or an unused recovery code.');
  }
  await forgetTries(ctx);
  if (!fromApp) await security('recovery_code_used', user.id);
  return next;
}

export async function confirmAuthenticator(ctx: WithSession<typeof me.confirmAuthenticator>) {
  const { db, session, body, config, security, mail } = ctx;
  const { user } = session;
  await countTry(ctx);
  // Hashing ten codes is slow on purpose.
  await ctx.limits.use('recoveryCodes', user.id);
  const recovery = await newRecoveryCodes(user.id);
  const token = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, user.id);
    if (!(await confirmNextAuthenticator(tx, config.SECRET_KEY, user.id, body.code))) return null;
    await saveRecoveryCodes(tx, user.id, recovery.hashes);
    await cancelTokens(tx, user.id);
    await endSessions(tx, user.id, { except: session.id });
    return replaceSession(tx, session, 'full', ctx.userAgent);
  });
  if (!token) {
    await security('code_failed', user.id);
    throw wrongCode('That code did not work. Enter the newest code from the new app.');
  }
  await forgetTries(ctx);
  ctx.setSession(token);
  await security('factor_changed', user.id);
  ctx.after(() => mail(factorChangedMail(user.email, config.WEB_ORIGIN)));
  return { recoveryCodes: recovery.codes };
}
