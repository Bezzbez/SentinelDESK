import type { Me, me } from '@sentineldesk/contracts';
import { conflict, invalid } from '../../core/errors';
import type { CurrentSession, WithSession } from '../../core/route';
import { endSessions, sessionRules } from '../../core/sessions';
import { assertGoodPassword, hashPassword, verifyPassword } from '../auth/passwords';
import { guessableWords, membershipsOf, passwordChangedMail } from '../auth/person';
import { cancelTokens } from '../auth/one-time';
import { newRecoveryCodes, saveRecoveryCodes } from '../auth/recovery-codes';
import { withCode } from '../auth/second-factor';
import { lockPerson, replaceSession } from '../auth/replace-session';

export async function describeMe(
  db: WithSession<unknown>['db'],
  { stage, user }: CurrentSession,
): Promise<Me> {
  const memberships = stage === 'full' ? await membershipsOf(db, user.id) : [];
  return {
    stage,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      isPlatformAdmin: user.isPlatformAdmin,
    },
    organizations: memberships.map(({ id, role, organization }) => ({
      name: organization.name,
      slug: organization.slug,
      role,
      membershipId: id,
    })),
  };
}

export async function rename({ db, session, body, security }: WithSession<typeof me.update>) {
  const { name } = await db.accounts.user.update({
    where: { id: session.user.id },
    data: { name: body.name },
  });
  if (name !== session.user.name) await security('name_changed', session.user.id);
  return describeMe(db, { ...session, user: { ...session.user, name } });
}

/** Asks for the current password again. Returns its hash, to notice a change made meanwhile. */
export async function confirmPassword(
  { db, limits, session, security }: Omit<WithSession<unknown>, 'body'>,
  plain: string,
  field: string,
) {
  const userId = session.user.id;
  await limits.use('password', userId);
  const { passwordHash } = await db.accounts.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(passwordHash, plain))) {
    await security('password_check_failed', userId);
    const message = "That isn't your current password. Try again.";
    throw invalid(message, { [field]: message }, 'WRONG_PASSWORD');
  }
  await limits.clear('password', userId);
  return passwordHash;
}

export async function changePassword(ctx: WithSession<typeof me.changePassword>) {
  const { db, session, body, config, mail } = ctx;
  const { user } = session;
  const oldHash = await confirmPassword(ctx, body.currentPassword, 'currentPassword');
  assertGoodPassword(body.newPassword, await guessableWords(db, user), 'newPassword');
  const passwordHash = await hashPassword(body.newPassword);

  const token = await db.accountsTransaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: user.id, passwordHash: oldHash },
      data: { passwordHash },
    });
    if (!count)
      throw conflict('CHANGED_MEANWHILE', 'Your password was changed meanwhile. Sign in again.');
    await cancelTokens(tx, user.id);
    await endSessions(tx, user.id, { except: session.id });
    return replaceSession(tx, session, 'full', ctx.userAgent);
  });
  ctx.setSession(token);
  await ctx.security('password_changed', user.id);
  ctx.after(() => mail(passwordChangedMail(user.email, config.WEB_ORIGIN)));
}

export async function renewRecoveryCodes(ctx: WithSession<typeof me.renewRecoveryCodes>) {
  const { session } = ctx;
  const userId = session.user.id;
  await confirmPassword(ctx, ctx.body.password, 'password');
  // Hashing ten codes is slow on purpose.
  await ctx.limits.use('recoveryCodes', userId);
  const { codes, hashes } = await newRecoveryCodes(userId);
  const token = await withCode(ctx, async (tx) => {
    await saveRecoveryCodes(tx, userId, hashes);
    return replaceSession(tx, session, 'full', ctx.userAgent);
  });
  ctx.setSession(token);
  await ctx.security('recovery_codes_renewed', userId);
  return { recoveryCodes: codes };
}

/** Sessions that are fully signed in and still work. */
export async function listSessions({ db, session }: WithSession<typeof me.sessions>) {
  const now = Date.now();
  const live = await db.accounts.session.findMany({
    where: {
      userId: session.user.id,
      stage: 'full',
      revokedAt: null,
      expiresAt: { gt: new Date(now) },
      lastUsedAt: { gte: new Date(now - sessionRules.idle) },
    },
    orderBy: { lastUsedAt: 'desc' },
  });
  return {
    sessions: live.map(({ id, userAgent, createdAt, lastUsedAt }) => ({
      id,
      userAgent,
      createdAt: createdAt.toISOString(),
      lastUsedAt: lastUsedAt.toISOString(),
      current: id === session.id,
    })),
  };
}

/** Ids of other people's sessions match nothing. The one in use is ended only when listed. */
export async function endMySessions(ctx: WithSession<typeof me.endSessions>) {
  const { db, session } = ctx;
  const { ids } = ctx.body;
  const userId = session.user.id;
  await confirmPassword(ctx, ctx.body.password, 'password');
  const token = await db.accountsTransaction(async (tx) => {
    await lockPerson(tx, userId);
    await endSessions(tx, userId, ids ? { ids } : { except: session.id });
    return ids?.includes(session.id) ? null : replaceSession(tx, session, 'full', ctx.userAgent);
  });
  if (token) ctx.setSession(token);
  else ctx.clearSession();
  await ctx.security('sessions_ended', userId);
}
