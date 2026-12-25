import { auth, organizations } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as invitations from './invitations';
import { leave, readLeaving } from './leaving';
import * as service from './service';

const manageMembers = { organization: 'member.manage' } as const;
const manageInvitations = { organization: 'invitation.manage' } as const;

export const organizationRoutes: Route[] = [
  route(organizations.get, { organization: 'organization.read' }, (c) =>
    service.getOrganization(c),
  ),
  route(organizations.update, { organization: 'organization.update' }, (c) =>
    service.updateOrganization(c, c.body),
  ),

  route(organizations.leaving, { organization: 'organization.leave' }, readLeaving),
  route(organizations.leave, { organization: 'organization.leave' }, leave),

  route(organizations.members, { organization: 'member.list' }, (c) =>
    service.listMembers(c, c.query),
  ),
  route(organizations.changeRole, manageMembers, (c) => service.changeRole(c, c.params.id, c.body)),
  route(organizations.suspend, manageMembers, (c) => service.suspendMember(c, c.params.id)),
  route(organizations.restore, manageMembers, (c) => service.restoreMember(c, c.params.id)),
  route(organizations.endSessions, manageMembers, (c) => service.endMemberSessions(c, c.params.id)),

  route(organizations.invitations, manageInvitations, (c) =>
    invitations.listInvitations(c, c.query),
  ),
  route(organizations.invite, manageInvitations, (c) => invitations.invite(c, c.body)),
  route(organizations.revokeInvitation, manageInvitations, (c) =>
    invitations.revokeInvitation(c, c.params.id),
  ),

  route(auth.openInvitation, 'public', (c) => invitations.openInvitation(c, c.body.token)),
  route(auth.acceptInvitation, 'public', (c) => invitations.acceptInvitation(c, c.body)),
];
