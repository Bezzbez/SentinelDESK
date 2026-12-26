import type { Database } from '@sentineldesk/database';
import type { Mail } from '../../core/mail';

/** Active memberships in active organizations. */
export const membershipsOf = (db: Database, userId: string) =>
  db.forUser(userId, (own) =>
    own.membership.findMany({
      where: { userId, status: 'active', organization: { status: 'active' } },
      include: { organization: true },
      orderBy: { organization: { name: 'asc' } },
    }),
  );

/** What someone who knows this person would guess first. */
export async function guessableWords(
  db: Database,
  user: { id: string; name: string; email: string },
) {
  const memberships = await membershipsOf(db, user.id);
  return [user.name, user.email, ...memberships.map((m) => m.organization.name)];
}

export const passwordChangedMail = (to: string, webOrigin: string): Mail => ({
  to,
  subject: 'Your SentinelDesk password was changed',
  text: [
    'Your password was just changed, and your other devices were signed out.',
    '',
    `If you did not do this, choose a new password now: ${webOrigin}/reset`,
    '',
  ].join('\n'),
});

export const manyWrongPasswordsMail = (to: string, webOrigin: string): Mail => ({
  to,
  subject: 'Many wrong passwords for your SentinelDesk account',
  text: [
    'Someone entered many wrong passwords for your account today. They did not get in.',
    '',
    `If it was not you and your password is short or used elsewhere, choose a new one: ${webOrigin}/reset`,
    '',
  ].join('\n'),
});

export const wrongCodesMail = (to: string, webOrigin: string): Mail => ({
  to,
  subject: 'Someone may know your SentinelDesk password',
  text: [
    'Someone entered your correct password, and then several wrong codes. They did not get in.',
    '',
    `If it was not you, choose a new password now: ${webOrigin}/reset`,
    '',
  ].join('\n'),
});

export const firstAppMail = (to: string, link: string): Mail => ({
  to,
  subject: 'Confirm your email for SentinelDesk',
  text: [
    'Someone signed in with your password and wants to add an authenticator app. If it was you, open this link in the same browser:',
    '',
    link,
    '',
    'It works once and for 10 minutes. If it was not you, do not open it. Someone may know your password, so choose a new one.',
    '',
  ].join('\n'),
});

export const factorAddedMail = (to: string, webOrigin: string): Mail => ({
  to,
  subject: 'An authenticator app was added to your SentinelDesk account',
  text: [
    'An authenticator app was just added to your account. Signing in now needs its code.',
    '',
    `If it was not you, tell an admin of your organization at once and choose a new password: ${webOrigin}/reset`,
    '',
  ].join('\n'),
});

export const resetMail = (to: string, link: string): Mail => ({
  to,
  subject: 'Choose a new SentinelDesk password',
  text: [
    'Someone asked to reset your SentinelDesk password. To choose a new one, open this link:',
    '',
    link,
    '',
    'It works once and for 10 minutes. If you did not ask for this, ignore this email. Your password stays the same.',
    '',
  ].join('\n'),
});

export const newEmailMail = (to: string, link: string): Mail => ({
  to,
  subject: 'Confirm your new email for SentinelDesk',
  text: [
    'Someone wants to use this address for their SentinelDesk account. If it was you, open this link in the browser where you are signed in:',
    '',
    link,
    '',
    'It works once and for 10 minutes. If it was not you, ignore this email. Nothing changes.',
    '',
  ].join('\n'),
});

/** To the old address, which cannot reset the password any more. */
export const emailChangedMail = (to: string): Mail => ({
  to,
  subject: 'Your SentinelDesk account has a new email address',
  text: [
    'Your account was just moved to another email address, and your other devices were signed out. This address no longer belongs to it.',
    '',
    'If it was not you, tell an admin of your organization at once.',
    '',
  ].join('\n'),
});

interface Moved {
  name: string;
  from: string;
  to: string;
  organization: { name: string; slug: string };
}
/** To the admins of an organization. They see both addresses on the People page anyway. */
export const memberMovedMail = (
  admin: string,
  { name, from, to, organization }: Moved,
  webOrigin: string,
): Mail => ({
  to: admin,
  subject: `${name} has a new email address in ${organization.name}`,
  text: [
    `${name} moved their SentinelDesk account to another email address. They keep their access to ${organization.name}.`,
    '',
    `Before: ${from}`,
    `Now: ${to}`,
    '',
    `If you did not expect this, ask them in another way than by email. You can suspend them here: ${webOrigin}/o/${organization.slug}/people`,
    '',
  ].join('\n'),
});

export const factorChangedMail = (to: string, webOrigin: string): Mail => ({
  to,
  subject: 'Your SentinelDesk account has a new authenticator app',
  text: [
    'Another authenticator app was just added in place of the one before, and your other devices were signed out. Your old recovery codes no longer work.',
    '',
    `If it was not you, tell an admin of your organization at once and choose a new password: ${webOrigin}/reset`,
    '',
  ].join('\n'),
});

export const factorRemovedMail = (to: string, webOrigin: string): Mail => ({
  to,
  subject: 'Your SentinelDesk authenticator app was removed',
  text: [
    'Whoever runs SentinelDesk removed the authenticator app from your account, because somebody said it was lost. You were signed out everywhere. Sign in with your password to add a new app.',
    '',
    `If you did not ask for this, tell an admin of your organization at once and choose a new password: ${webOrigin}/reset`,
    '',
  ].join('\n'),
});
