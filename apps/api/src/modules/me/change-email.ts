import type { me } from '@sentineldesk/contracts';
import { conflict } from '../../core/errors';
import type { WithSession } from '../../core/route';
import { endSessions } from '../../core/sessions';
import { cancelTokens, deadLink, findToken, issueToken, useUp } from '../auth/one-time';
import { emailChangedMail, memberMovedMail, membershipsOf, newEmailMail } from '../auth/person';
import { lockPerson, replaceSession } from '../auth/replace-session';
import { withCode } from '../auth/second-factor';
import { confirmPassword, describeMe } from './service';

/** Tells nobody whether the address is taken. Its owner only gets an email that they can ignore. */
export async function requestEmail(ctx: WithSession<typeof me.requestEmail>) {
  const { db, session, body, limits, config, mail, security } = ctx;
  const { id } = session.user;
  await confirmPassword(ctx, body.password, 'password');
  await limits.use('newEmail', id);
  // Also made for an address that is taken, so that both take the same time.
  const token = await withCode(ctx, (tx) => issueToken(tx, id, 'new_email', body.email));
  await security('email_change_requested', id);
  ctx.after(async () => {
    if (await db.accounts.user.findUnique({ where: { email: body.email } })) return;
    await mail(newEmailMail(body.email, `${config.WEB_ORIGIN}/new-email#${token}`));
  });
}

/** Work goes to the new address from now on, so whoever answers for the organization has to know. */
async function tellAdmins(
  { db, session, mail, config }: WithSession<typeof me.confirmEmail>,
  to: string,
) {
  const { user } = session;
  for (const { organization } of await membershipsOf(db, user.id)) {
    const admins = await db.forOrganization(organization.id, (tenant) =>
      tenant.membership.findMany({
        where: {
          organizationId: organization.id,
          role: 'admin',
          status: 'active',
          userId: { not: user.id },
          user: { status: 'active' },
        },
        select: { user: { select: { email: true } } },
      }),
    );
    const change = { name: user.name, from: user.email, to, organization };
    for (const admin of admins)
      await mail(memberMovedMail(admin.user.email, change, config.WEB_ORIGIN));
  }
}

/** Only for the person who asked: a link that someone else forwards moves nobody's account. */
export async function confirmEmail(ctx: WithSession<typeof me.confirmEmail>) {
  const { db, session, body, limits, mail } = ctx;
  const { user } = session;
  await limits.use('tokenIp', ctx.network);
  const link = await findToken(db.accounts, body.token, 'new_email');
  if (!link?.newEmail || link.userId !== user.id) throw deadLink();
  const email = link.newEmail;

  const token = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, user.id);
    if (!(await useUp(tx, body.token, 'new_email', user.id))) throw deadLink();
    if (await tx.user.findUnique({ where: { email } }))
      throw conflict('EMAIL_NOT_AVAILABLE', 'This address cannot be used. Choose another one.');
    // Links that were sent to the old address must stop working.
    await cancelTokens(tx, user.id);
    await tx.user.update({ where: { id: user.id }, data: { email } });
    await endSessions(tx, user.id, { except: session.id });
    return replaceSession(tx, session, 'full', ctx.userAgent);
  });
  ctx.setSession(token);
  await ctx.security('email_changed', user.id);
  ctx.after(() => mail(emailChangedMail(user.email)));
  ctx.after(() => tellAdmins(ctx, email));
  return describeMe(db, { ...session, user: { ...user, email } });
}
