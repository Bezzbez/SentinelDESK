import type { OrganizationContext } from './service';
import * as repo from './repository';
import type { InvitationRow } from './repository';

type Context = Pick<OrganizationContext, 'tenant' | 'audit'>;

export const isOpen = (invitation: InvitationRow) =>
  !invitation.acceptedAt && !invitation.revokedAt && invitation.expiresAt > new Date();

export async function revoke(c: Context, invitation: InvitationRow, reason?: string) {
  await repo.closeInvitation(c.tenant, invitation.id, { revokedAt: new Date() });
  // An expired one had already stopped working, so nothing changed for anyone.
  if (!isOpen(invitation)) return;
  await c.audit({
    action: 'invitation.revoked',
    recordType: 'invitation',
    recordId: invitation.id,
    changes: { status: { from: 'open', to: 'revoked' } },
    ...(reason && { reason }),
  });
}

/** Otherwise a removed admin could come back with an invitation sent to another address. */
export async function revokeSentBy(c: Context, organizationId: string, memberId: string) {
  for (const invitation of await repo.findWaitingInvitationsFrom(
    c.tenant,
    organizationId,
    memberId,
  ))
    await revoke(c, invitation, 'The person who sent it is no longer an admin');
}
