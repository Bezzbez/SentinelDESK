import { z } from 'zod';
import { AccountStatus, Email, Id, Name, Role, Slug, TimeZone, Timestamp, Version } from './common';
import { endpoint } from './endpoint';

const Org = z.strictObject({ org: Slug });
const OrgRecord = z.strictObject({ org: Slug, id: Id });

export const Organization = z.strictObject({
  name: z.string(),
  slug: Slug,
  timeZone: z.string(),
  version: Version,
});
export type Organization = z.infer<typeof Organization>;

/** Members of the organization see only id, name and role. Admins and managers see the rest. */
export const Member = z.strictObject({
  id: Id,
  name: z.string(),
  role: Role,
  email: z.string().optional(),
  status: AccountStatus.optional(),
  lastSeenAt: Timestamp.nullable().optional(),
  version: Version.optional(),
});
export type Member = z.infer<typeof Member>;

export const Invitation = z.strictObject({
  id: Id,
  email: z.string(),
  role: Role,
  invitedBy: z.string().nullable(),
  createdAt: Timestamp,
  expiresAt: Timestamp,
});
export type Invitation = z.infer<typeof Invitation>;

export const organizations = {
  get: endpoint({ method: 'GET', path: '/orgs/:org', params: Org, response: Organization }),
  update: endpoint({
    method: 'PATCH',
    path: '/orgs/:org',
    params: Org,
    body: z.strictObject({
      name: Name.optional(),
      timeZone: TimeZone.optional(),
      version: Version,
    }),
    response: Organization,
  }),
  members: endpoint({
    method: 'GET',
    path: '/orgs/:org/members',
    params: Org,
    response: z.strictObject({ members: z.array(Member) }),
  }),
  changeRole: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/members/:id',
    params: OrgRecord,
    body: z.strictObject({ role: Role, version: Version }),
    response: Member,
  }),
  suspend: endpoint({
    method: 'POST',
    path: '/orgs/:org/members/:id/suspend',
    params: OrgRecord,
    response: Member,
  }),
  restore: endpoint({
    method: 'POST',
    path: '/orgs/:org/members/:id/restore',
    params: OrgRecord,
    response: Member,
  }),
  endSessions: endpoint({
    method: 'POST',
    path: '/orgs/:org/members/:id/end-sessions',
    params: OrgRecord,
  }),
  invitations: endpoint({
    method: 'GET',
    path: '/orgs/:org/invitations',
    params: Org,
    response: z.strictObject({ invitations: z.array(Invitation) }),
  }),
  invite: endpoint({
    method: 'POST',
    path: '/orgs/:org/invitations',
    params: Org,
    body: z.strictObject({ email: Email, role: Role }),
    response: Invitation,
  }),
  revokeInvitation: endpoint({
    method: 'POST',
    path: '/orgs/:org/invitations/:id/revoke',
    params: OrgRecord,
  }),
};

export const PlatformOrganization = z.strictObject({
  id: Id,
  name: z.string(),
  slug: Slug,
  status: AccountStatus,
  createdAt: Timestamp,
  /** true until the first person joins. Only then can the platform send another admin invitation. */
  waitingForAdmin: z.boolean(),
});
export type PlatformOrganization = z.infer<typeof PlatformOrganization>;

/** For platform admins. Gives no access to what is inside an organization. */
export const platform = {
  organizations: endpoint({
    method: 'GET',
    path: '/platform/orgs',
    response: z.strictObject({ organizations: z.array(PlatformOrganization) }),
  }),
  createOrganization: endpoint({
    method: 'POST',
    path: '/platform/orgs',
    body: z.strictObject({ name: Name, slug: Slug, adminEmail: Email }),
    response: PlatformOrganization,
  }),
  /** Replaces the first admin's invitation. Refused once anyone has joined. */
  inviteFirstAdmin: endpoint({
    method: 'POST',
    path: '/platform/orgs/:id/invite-admin',
    params: z.strictObject({ id: Id }),
    body: z.strictObject({ email: Email }),
  }),
  suspend: endpoint({
    method: 'POST',
    path: '/platform/orgs/:id/suspend',
    params: z.strictObject({ id: Id }),
    response: PlatformOrganization,
  }),
  restore: endpoint({
    method: 'POST',
    path: '/platform/orgs/:id/restore',
    params: z.strictObject({ id: Id }),
    response: PlatformOrganization,
  }),
};
