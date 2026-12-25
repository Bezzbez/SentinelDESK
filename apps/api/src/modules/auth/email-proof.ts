import type { auth } from '@sentineldesk/contracts';
import type { AccountDb } from '@sentineldesk/database';
import { AppError } from '../../core/errors';
import type { Base, CurrentSession, WithSession } from '../../core/route';
import { proveEmail } from '../../core/sessions';
import { deadLink, findToken, issueToken, useUp } from './one-time';
import { firstAppMail } from './person';
import { lockPerson } from './replace-session';
import { signInKey } from './sign-in';
import { alreadySetUp } from './totp';

/**
 * A password alone must not be enough to add the first authenticator app: whoever adds it owns the
 * account from then on. So the browser that does it must also have shown that it can read the
 * account's email, with a link or with the invitation or reset link it used just before.
 */
export function requireProof(session: CurrentSession) {
  if (session.stage !== 'setup') throw alreadySetUp();
  if (!session.emailProven)
    throw new AppError(
      403,
      'CONFIRM_EMAIL_FIRST',
      'Open the link we send to your email before you add an authenticator app.',
    );
}

/** For the browser that just used a link sent to this address. Kept in a cookie until sign-in. */
export const issueProof = (db: AccountDb, userId: string) => issueToken(db, userId, 'email_proof');

/** They know the password of this account, so a limit may be told, unlike with a reset link. */
export async function requestSetupLink(ctx: WithSession<typeof auth.requestSetupLink>) {
  const { db, limits, session, config, mail, security } = ctx;
  if (session.stage !== 'setup') throw alreadySetUp();
  const { id, email } = session.user;
  // Per address as well, so that someone else's requests do not use up the owner's.
  await limits.use('setupLinkAccountIp', signInKey(email, ctx.network));
  await limits.use('setupLinkAccount', id);
  await security('setup_link_requested', id);
  const token = await issueToken(db.accounts, id, 'first_app');
  ctx.after(() => mail(firstAppMail(email, `${config.WEB_ORIGIN}/confirm#${token}`)));
}

/**
 * Only the browser that opens the link gains anything, never the session that asked for it:
 * that one may belong to someone else who waits for the owner to click.
 */
export async function confirmEmail(
  ctx: Base<typeof auth.confirmEmail> & { session: CurrentSession | null },
) {
  const { db, limits, body, session } = ctx;
  await limits.use('tokenIp', ctx.network);
  const link = await findToken(db.accounts, body.token, 'first_app');
  if (!link || link.user.totp?.confirmedAt) throw deadLink();
  const { userId } = link;

  const proof = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, userId);
    if (!(await useUp(tx, body.token, 'first_app', userId))) throw deadLink();
    if (session?.user.id === userId && (await proveEmail(tx, session.id))) return null;
    return issueProof(tx, userId);
  });
  await ctx.security('email_confirmed', userId);
  if (proof) ctx.setEmailProof(proof);
  return { signedIn: !proof };
}
