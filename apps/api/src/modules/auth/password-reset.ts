import type { auth } from '@sentineldesk/contracts';
import type { Base } from '../../core/route';
import { endSessions } from '../../core/sessions';
import { issueProof } from './email-proof';
import { cancelTokens, deadLink, findToken, useUp } from './one-time';
import { assertGoodPassword, hashPassword } from './passwords';
import { guessableWords, passwordChangedMail, resetMail } from './person';
import { issueResetToken, resetLink } from './reset';
import { hasAttempt, signInKey } from './sign-in';

/** Answers the same for every email. The account is looked up only after the answer is sent. */
export async function requestReset(ctx: Base<typeof auth.requestReset>) {
  const { db, limits, body, config, mail, security } = ctx;
  await limits.use('resetIp', ctx.network);
  // Per address as well, so a stranger's requests do not use up the owner's.
  if (!(await hasAttempt(limits, 'resetAccountIp', signInKey(body.email, ctx.network)))) return;
  if (!(await hasAttempt(limits, 'resetAccount', signInKey(body.email, 'all')))) return;
  ctx.after(async () => {
    const user = await db.accounts.user.findUnique({ where: { email: body.email } });
    await security('password_reset_requested', user?.id);
    if (user?.status !== 'active') return;
    const token = await db.accountsTransaction((tx) => issueResetToken(tx, user.id));
    await mail(resetMail(user.email, resetLink(config.WEB_ORIGIN, token)));
  });
}

/** Ends every session. The person then signs in with the new password and their code. */
export async function confirmReset(ctx: Base<typeof auth.confirmReset>) {
  const { db, limits, body, config, mail } = ctx;
  await limits.use('tokenIp', ctx.network);
  const link = await findToken(db.accounts, body.token, 'password_reset');
  if (!link) throw deadLink();
  const { user } = link;
  // Before the link is used up, so a refused password can be corrected.
  assertGoodPassword(body.password, await guessableWords(db, user));
  const passwordHash = await hashPassword(body.password);

  const proof = await db.accountsTransaction(async (tx) => {
    const { count: changed } = await tx.user.updateMany({
      where: { id: user.id, status: 'active' },
      data: { passwordHash },
    });
    // Throwing also undoes the password above.
    if (!changed || !(await useUp(tx, body.token, 'password_reset', user.id))) throw deadLink();
    await cancelTokens(tx, user.id);
    await endSessions(tx, user.id);
    return user.totp?.confirmedAt ? null : issueProof(tx, user.id);
  });
  if (proof) ctx.setEmailProof(proof);
  await limits.clear('signInAccountIp', signInKey(user.email, ctx.network));
  // Whoever used these up with the old password can no longer reach the code step.
  await limits.clear('code', user.id);
  await limits.clear('codeDay', user.id);
  await ctx.security('password_reset', user.id);
  ctx.after(() => mail(passwordChangedMail(user.email, config.WEB_ORIGIN)));
}
