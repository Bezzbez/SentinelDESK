import type {
  auth,
  BodyOf,
  Invitation,
  organizations,
  QueryOf,
  ResponseOf,
  Role,
} from '@sentineldesk/contracts';
import type { TenantDb } from '@sentineldesk/database';
import { hashToken, newToken } from '../../core/crypto';
import { AppError, conflict, invalid, notFound } from '../../core/errors';
import { toPage } from '../../core/paging';
import { placeOf, toPlace } from '../../core/place';
import type { AuditEntry, Base, CurrentSession } from '../../core/route';
import { issueProof } from '../auth/email-proof';
import { assertGoodPassword, hashPassword } from '../auth/passwords';
import * as repo from './repository';
import type { InvitationRow } from './repository';
import { isOpen, revoke } from './revoke-invitation';
import { checkCallerAgain, lockActive, type OrganizationContext } from './service';

const sevenDays = 7 * 24 * 60 * 60 * 1000;
const replaced = 'Replaced by a new invitation';

const present = (invitation: InvitationRow, invitedBy: string | null): Invitation => ({
  id: invitation.id,
  email: invitation.email,
  role: invitation.role,
  invitedBy,
  createdAt: invitation.createdAt.toISOString(),
  expiresAt: invitation.expiresAt.toISOString(),
});

export async function listInvitations(
  c: OrganizationContext,
  { search, cursor, limit }: QueryOf<typeof organizations.invitations>,
): Promise<ResponseOf<typeof organizations.invitations>> {
  const rows = await repo.listInvitations(
    c.tenant,
    c.organization.id,
    search,
    limit + 1,
    toPlace(cursor),
  );
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.createdAt, row.id));
  return { invitations: page.map((row) => present(row, row.invitedBy?.user.name ?? null)), next };
}

/** Also used when the platform creates an organization, so it needs less than a member's request. */
export interface Sender extends Pick<
  OrganizationContext,
  'tenant' | 'audit' | 'after' | 'mail' | 'config'
> {
  organization: { id: string; name: string };
  /** Null for the platform. */
  invitedBy: { id: string; name: string } | null;
}

export async function sendInvitation(
  { tenant, audit, after, mail, config, organization, invitedBy }: Sender,
  { email, role }: { email: string; role: Role },
): Promise<Invitation> {
  const token = newToken();
  const invitation = await repo.createInvitation(tenant, {
    organizationId: organization.id,
    email,
    role,
    tokenHash: hashToken(token),
    invitedById: invitedBy?.id ?? null,
    expiresAt: new Date(Date.now() + sevenDays),
  });
  await audit({
    action: 'invitation.sent',
    recordType: 'invitation',
    recordId: invitation.id,
    changes: { email: { from: null, to: email }, role: { from: null, to: role } },
  });

  // After the #, so browsers never send it and it stays out of server logs.
  const link = `${config.WEB_ORIGIN}/invitation#${token}`;
  after(() =>
    mail({
      to: email,
      subject: 'Your invitation to SentinelDesk',
      text: [
        `${invitedBy?.name ?? 'SentinelDesk'} invited you to join ${organization.name} as ${role === 'admin' ? 'an' : 'a'} ${role}.`,
        `Open this link to accept:\n${link}`,
        'The link works once and stops working after 7 days. If you did not expect this, you can ignore it.',
      ].join('\n\n'),
    }),
  );
  return present(invitation, invitedBy?.name ?? null);
}

export async function invite(
  c: OrganizationContext,
  wanted: { email: string; role: Role },
): Promise<Invitation> {
  await lockActive(c);
  await checkCallerAgain(c, 'invitation.manage');
  const member = await repo.findMemberByEmail(c.tenant, c.organization.id, wanted.email);
  // Someone who left may be asked back. Only they can say yes.
  const left = member?.leftAt;
  if (member?.status === 'suspended' && !left)
    throw conflict(
      'MEMBER_SUSPENDED',
      'This person is suspended in this organization. Restore them instead of inviting them again.',
    );
  if (member && !left) throw conflict('ALREADY_MEMBER', 'This person is already a member.');

  await c.limits.use('inviteOrganization', c.organization.id);
  const previous = await repo.findWaitingInvitation(c.tenant, c.organization.id, wanted.email);
  if (previous) await revoke(c, previous, replaced);
  return sendInvitation(
    { ...c, invitedBy: { id: c.membership.id, name: c.session.user.name } },
    wanted,
  );
}

/** For the platform, before anyone has joined: the new link becomes the only one that works. */
export async function replaceAllInvitations(sender: Sender, wanted: { email: string; role: Role }) {
  const waiting = await repo.findAllWaitingInvitations(sender.tenant, sender.organization.id);
  for (const invitation of waiting) await revoke(sender, invitation, replaced);
  await sendInvitation(sender, wanted);
}

export async function revokeInvitation(c: OrganizationContext, id: string): Promise<void> {
  await lockActive(c);
  await checkCallerAgain(c, 'invitation.manage');
  const invitation = await repo.findInvitation(c.tenant, c.organization.id, id);
  if (!invitation) throw notFound();
  if (invitation.acceptedAt)
    throw conflict(
      'INVITATION_ACCEPTED',
      'This invitation was already accepted. Suspend the member instead.',
    );
  if (isOpen(invitation)) await revoke(c, invitation);
}

// ---------- For the person who received the link ----------

type PublicContext = Omit<Base<unknown>, 'params' | 'query' | 'body'> & {
  session: CurrentSession | null;
};

/** The same answer for every reason, so a stranger learns nothing by trying links. */
const deadInvitation = () =>
  new AppError(
    404,
    'INVITATION_INVALID',
    'This invitation no longer works. Ask the person who invited you to send a new one.',
  );
/** docs/permissions.md: the platform must not get into an organization by itself. */
export const platformStaysOut = () =>
  conflict(
    'PLATFORM_ADMIN',
    'This email belongs to a platform admin, who cannot be the first admin of an organization.',
  );
const signInFirst = () =>
  new AppError(
    401,
    'SIGN_IN_TO_ACCEPT',
    'This email already has an account. Sign in with it to accept the invitation.',
  );

/** Nothing is wrong with the invitation: this browser only does not have it any more. */
const notKept = () =>
  new AppError(404, 'INVITATION_NOT_KEPT', 'Open the link from the invitation email again.');

/** The link itself, or the one this browser keeps in a cookie that no script can read. */
async function readInvitation(c: PublicContext, sent: string | undefined) {
  const { db, limits, network } = c;
  const token = sent ?? c.keptInvitation;
  if (!token) throw notKept();
  await limits.use('tokenIp', network);
  const forget = () => {
    if (token === c.keptInvitation) c.forgetInvitation();
  };
  const linkIsDead = () => {
    forget();
    return deadInvitation();
  };
  const hash = hashToken(token);
  const invitation = await db.forInvitation(hash, (own) => repo.findInvitationByToken(own, hash));
  if (!invitation || !isOpen(invitation)) throw linkIsDead();
  const organization = await db.forOrganization(invitation.organizationId, (tenant) =>
    repo.findOrganization(tenant, invitation.organizationId),
  );
  if (organization?.status !== 'active') throw linkIsDead();
  const account = await db.accounts.user.findUnique({
    where: { email: invitation.email },
    select: { id: true },
  });
  return { token, invitation, organization, hasAccount: account !== null, forget, linkIsDead };
}

export async function openInvitation(
  c: PublicContext,
  body: BodyOf<typeof auth.openInvitation>,
): Promise<ResponseOf<typeof auth.openInvitation>> {
  const { token, invitation, organization, hasAccount } = await readInvitation(c, body.token);
  // Someone without an account goes on with the link itself, which works once.
  if (hasAccount && body.token) c.keepInvitation(token);
  const admins = await c.db.forOrganization(organization.id, (tenant) =>
    repo.listAdmins(tenant, organization.id),
  );
  return {
    id: invitation.id,
    organization: organization.name,
    email: invitation.email,
    role: invitation.role,
    hasAccount,
    // Shown before joining: someone may have made themself admin with a second address.
    admins: admins.map(({ user }) => ({ name: user.name, email: user.email })),
  };
}

type AcceptBody = BodyOf<typeof auth.acceptInvitation>;
interface NewAccount {
  name: string;
  email: string;
  passwordHash: string;
}

/** Hashing is slow on purpose, so it happens before the organization is locked. */
async function prepareAccount(
  { name, password }: AcceptBody,
  email: string,
  organization: string,
): Promise<NewAccount> {
  if (!name || !password)
    throw invalid('Check the highlighted fields.', {
      ...(!name && { name: 'Enter a name.' }),
      ...(!password && { password: 'Choose a password.' }),
    });
  assertGoodPassword(password, [organization, name, email]);
  return { name, email, passwordHash: await hashPassword(password) };
}

function signedInAs(session: CurrentSession | null, email: string) {
  if (session?.stage !== 'full' || session.user.email !== email) throw signInFirst();
  return session.user;
}

export async function acceptInvitation(
  c: PublicContext,
  body: AcceptBody,
): Promise<{ slug: string }> {
  const { invitation, organization, hasAccount, forget, linkIsDead } = await readInvitation(
    c,
    body.token,
  );
  // Another tab may have opened another one since. Nobody joins what they did not see.
  if (body.id && body.id !== invitation.id)
    throw conflict(
      'OTHER_INVITATION',
      'Another invitation was opened in this browser. Open the link from the email again.',
    );
  const existing = hasAccount ? signedInAs(c.session, invitation.email) : null;
  // Only the platform sends invitations without a member's name on them.
  if (existing?.isPlatformAdmin && !invitation.invitedById) throw platformStaysOut();
  const fresh = existing ? null : await prepareAccount(body, invitation.email, organization.name);

  const { slug, proof } = await c.db.forOrganization(organization.id, async (tenant) => {
    // Read again under the lock: a parallel accept, a revoke or a suspension may have won.
    const current = await repo.lockOrganization(tenant, organization.id);
    const still = await repo.findInvitation(tenant, organization.id, invitation.id);
    if (current?.status !== 'active' || !still || !isOpen(still)) throw linkIsDead();

    const user = existing ?? (fresh && (await repo.createAccount(tenant, fresh)));
    if (!user) throw signInFirst();
    await join(tenant, still, user, c.requestId);
    // The invitation came by email, so they need no second link to add their authenticator app.
    return { slug: current.slug, proof: fresh && (await issueProof(tenant, user.id)) };
  });
  if (proof) c.setEmailProof(proof);
  forget();
  return { slug };
}

async function join(
  tenant: TenantDb,
  { id, organizationId, email, role }: InvitationRow,
  user: { id: string; name: string },
  requestId: string,
) {
  const already = await repo.findMemberByEmail(tenant, organizationId, email);
  const back = already?.leftAt ? already : null;
  if (already?.status === 'suspended' && !back) throw deadInvitation();
  if (already && !back)
    throw conflict('ALREADY_MEMBER', 'You are already a member of this organization.');

  // The same row as before, so what they did then and do now is by one person.
  const member = back
    ? await repo.updateMember(tenant, organizationId, back.id, {
        role,
        status: 'active',
        leftAt: null,
      })
    : await repo.createMember(tenant, { organizationId, userId: user.id, role });
  await repo.markActivated(tenant, organizationId);
  await repo.closeInvitation(tenant, id, { acceptedAt: new Date() });
  const entry: AuditEntry = {
    action: 'invitation.accepted',
    recordType: 'invitation',
    recordId: id,
    changes: { status: { from: 'open', to: 'accepted' }, role: { from: null, to: role } },
  };
  await repo.recordEvent(
    tenant,
    organizationId,
    { id: member.id, name: user.name },
    requestId,
    entry,
  );
}
