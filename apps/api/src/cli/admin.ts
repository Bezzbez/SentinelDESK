import { Email, Name } from '@sentineldesk/contracts';
import { type AccountDb, type Database, saveSecurityEvent } from '@sentineldesk/database';
import { endSessions } from '../core/sessions';
import { cancelTokens } from '../modules/auth/one-time';
import { issueResetToken, resetLink } from '../modules/auth/reset';

/**
 * Creates a platform admin without a password, or finds the existing one.
 * Returns a one-time link for choosing the password.
 */
export async function createPlatformAdmin(
  db: Database,
  webOrigin: string,
  input: { name: string; email: string },
): Promise<{ created: boolean; link: string }> {
  const name = Name.parse(input.name);
  const email = Email.parse(input.email);
  return db.accountsTransaction(async (accounts) => {
    const existing = await accounts.user.findUnique({ where: { email } });
    if (existing && !existing.isPlatformAdmin)
      throw new Error(
        'This email belongs to an ordinary account, which cannot become a platform admin. Use another email.',
      );
    const id = existing?.id ?? (await addAdmin(accounts, name, email));
    // Whoever can run this command decides, so only the newest link works.
    await cancelTokens(accounts, id);
    const link = resetLink(webOrigin, await issueResetToken(accounts, id));
    return { created: !existing, link };
  });
}

async function addAdmin(accounts: AccountDb, name: string, email: string): Promise<string> {
  const { id } = await accounts.user.create({ data: { name, email, isPlatformAdmin: true } });
  await saveSecurityEvent(accounts, {
    userId: id,
    kind: 'platform_admin.created',
    requestId: 'command-line',
  });
  return id;
}

/**
 * For someone who lost their authenticator app and every recovery code. They still need their
 * password and a link sent to their email before they can add another app.
 */
export async function removeAuthenticator(db: Database, input: string): Promise<void> {
  const email = Email.parse(input);
  await db.accountsTransaction(async (accounts) => {
    const user = await accounts.user.findUnique({ where: { email } });
    if (!user) throw new Error('No account uses this email address.');
    const { count } = await accounts.totpCredential.deleteMany({ where: { userId: user.id } });
    if (!count) throw new Error('This account has no authenticator app. Nothing changed.');
    await accounts.recoveryCode.deleteMany({ where: { userId: user.id } });
    await cancelTokens(accounts, user.id);
    await endSessions(accounts, user.id);
    await saveSecurityEvent(accounts, {
      userId: user.id,
      kind: 'factor_removed',
      requestId: 'command-line',
    });
  });
}
