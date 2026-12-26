import type { auth, SessionStage } from '@sentineldesk/contracts';
import { hashToken } from '../../core/crypto';
import { AppError, tooMany } from '../../core/errors';
import type { LimitName, Limits } from '../../core/limits';
import type { Base, CurrentSession } from '../../core/route';
import { endSessions, startSession } from '../../core/sessions';
import { useUp } from './one-time';
import { hashPassword, isOldHash, verifyPassword } from './passwords';
import { manyWrongPasswordsMail } from './person';

const wrongSignIn = () =>
  new AppError(
    401,
    'WRONG_SIGN_IN',
    "That email and password don't match. Check both and try again.",
  );

/** The email is hashed, so the rate limit table holds no addresses that people typed. */
export const signInKey = (email: string, network: string) =>
  Buffer.from(hashToken(`${email}\n${network}`)).toString('base64url');

/** Uses one attempt. False means none were left. */
export async function hasAttempt(limits: Limits, name: LimitName, key: string): Promise<boolean> {
  try {
    await limits.use(name, key);
    return true;
  } catch (error) {
    if (error instanceof AppError && error.status === 429) return false;
    throw error;
  }
}

/** Every refusal below does the same work and gives the same answer, whatever the reason. */
export async function signIn(ctx: Base<typeof auth.signIn> & { session: CurrentSession | null }) {
  const { db, limits, body, network, security } = ctx;
  const key = signInKey(body.email, network);
  await limits.use('signInIp', network);
  // Counted before the password is checked, so parallel guesses cannot slip past the limit.
  const allowed = await hasAttempt(limits, 'signInAccountIp', key);
  const user = await db.accounts.user.findUnique({ where: { email: body.email } });
  if (!allowed) {
    await security('sign_in_limited', user?.id);
    throw tooMany();
  }

  const correct = await verifyPassword(user?.passwordHash ?? null, body.password);
  const opened =
    correct && user?.status === 'active' ? await openSession(ctx, user, body.password) : null;
  if (!opened) {
    await security('sign_in_failed', user?.id);
    await countEverywhere(ctx, user);
    throw wrongSignIn();
  }
  await limits.clear('signInAccountIp', key);
  // Without a later sign_in, this shows that someone has the password but not the second factor.
  await security('password_accepted', opened.userId);
  ctx.setSession(opened.token);
  if (ctx.emailProof) ctx.clearEmailProof();
  return { stage: opened.stage };
}

/**
 * Counts wrong passwords from all addresses together and warns the owner once a day. It never
 * blocks, because that would let a stranger lock someone out. Unknown emails are counted too, so
 * both take the same time.
 */
async function countEverywhere(
  { limits, mail, warn, body, config }: Base<typeof auth.signIn>,
  user: { email: string; status: string } | null,
) {
  const left = await limits.use('signInAccount', signInKey(body.email, 'all')).catch(() => null);
  if (left === 0 && user?.status === 'active')
    warn(() => mail(manyWrongPasswordsMail(user.email, config.WEB_ORIGIN)));
}

/**
 * Null if the account was suspended or its password changed while we were checking it. A hash from
 * before the cost was raised is replaced here, because only now the password is known.
 */
async function openSession(
  {
    db,
    session,
    userAgent,
    emailProof,
  }: Pick<Base<unknown>, 'db' | 'userAgent' | 'emailProof'> & { session: CurrentSession | null },
  user: { id: string; passwordHash: string | null },
  password: string,
) {
  // Before the transaction, because it takes long on purpose.
  const renewed =
    user.passwordHash && isOldHash(user.passwordHash) ? await hashPassword(password) : null;
  return db.accountsTransaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: user.id, status: 'active', passwordHash: user.passwordHash },
      data: { updatedAt: new Date(), ...(renewed && { passwordHash: renewed }) },
    });
    if (!count) return null;
    if (session) await endSessions(tx, session.user.id, { ids: [session.id] });
    const app = await tx.totpCredential.findUnique({ where: { userId: user.id } });
    const stage: SessionStage = app?.confirmedAt ? 'code' : 'setup';
    const emailProven =
      stage === 'setup' &&
      emailProof !== null &&
      (await useUp(tx, emailProof, 'email_proof', user.id));
    const token = await startSession(tx, user.id, stage, userAgent, { emailProven });
    return { userId: user.id, stage, token };
  });
}
