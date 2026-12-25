import { randomUUID } from 'node:crypto';
import type {
  BodyOf,
  platform,
  PlatformOrganization,
  QueryOf,
  ResponseOf,
} from '@sentineldesk/contracts';
import type { Organization, TenantDb } from '@sentineldesk/database';
import type { z } from 'zod';
import { AppError, conflict, notFound } from '../../core/errors';
import { toPage } from '../../core/paging';
import { namePlaceOf, toNamePlace } from '../../core/place';
import type { AuditEntry, WithSession } from '../../core/route';
import {
  platformStaysOut,
  replaceAllInvitations,
  sendInvitation,
} from '../organizations/invitations';
import { hasMembers, lockOrganization, recordEvent } from '../organizations/service';
import * as repo from './repository';

type PlatformContext = Omit<WithSession<unknown>, 'params' | 'query' | 'body'>;
type View = z.infer<typeof PlatformOrganization>;

const present = ({ id, name, slug, status, createdAt, activatedAt }: Organization): View => ({
  id,
  name,
  slug,
  status,
  createdAt: createdAt.toISOString(),
  waitingForAdmin: activatedAt === null,
});

/** Members see that the platform did it, not which person. The request id links to the log. */
const auditAs =
  (c: PlatformContext, tenant: TenantDb, organizationId: string) => (entry: AuditEntry) =>
    recordEvent(tenant, organizationId, null, c.requestId, entry);

export async function listOrganizations(
  c: PlatformContext,
  { search, cursor, limit }: QueryOf<typeof platform.organizations>,
): Promise<ResponseOf<typeof platform.organizations>> {
  const after = toNamePlace(cursor);
  const rows = await c.db.forPlatform((db) => repo.listOrganizations(db, search, limit + 1, after));
  const { page, next } = toPage(rows, limit, namePlaceOf);
  return { organizations: page.map(present), next };
}

async function refusePlatformAdmin({ db }: PlatformContext, email: string) {
  const account = await db.accounts.user.findUnique({
    where: { email },
    select: { isPlatformAdmin: true },
  });
  if (account?.isPlatformAdmin) throw platformStaysOut();
}

export async function createOrganization(
  c: PlatformContext,
  { name, slug, adminEmail }: BodyOf<typeof platform.createOrganization>,
): Promise<View> {
  await refusePlatformAdmin(c, adminEmail);
  const id = randomUUID();
  return c.db.forOrganization(id, async (tenant) => {
    const organization = await repo.createOrganization(tenant, { id, name, slug });
    if (!organization)
      throw new AppError(409, 'SLUG_TAKEN', 'Another organization uses this address.', {
        slug: 'Choose a different one.',
      });
    const audit = auditAs(c, tenant, id);
    await audit({
      action: 'organization.created',
      recordType: 'organization',
      recordId: id,
      changes: { name: { from: null, to: name }, slug: { from: null, to: slug } },
    });
    await sendInvitation(
      { ...c, tenant, audit, organization, invitedBy: null },
      { email: adminEmail, role: 'admin' },
    );
    return present(organization);
  });
}

/** Only until someone joins. Later, an invitation would let the platform into a customer's data. */
export async function inviteFirstAdmin(
  c: PlatformContext,
  id: string,
  email: string,
): Promise<void> {
  await refusePlatformAdmin(c, email);
  return c.db.forOrganization(id, async (tenant) => {
    const organization = await lockOrganization(tenant, id);
    if (!organization) throw notFound();
    // Either one is enough to refuse, so a missing timestamp can never open a way in.
    if (organization.activatedAt || (await hasMembers(tenant, id)))
      throw conflict(
        'ALREADY_STARTED',
        'Someone has already joined this organization. Its own admins invite people now.',
      );
    if (organization.status !== 'active')
      throw conflict(
        'ORGANIZATION_SUSPENDED',
        'This organization is suspended. Restore it before sending an invitation.',
      );
    await c.limits.use('inviteOrganization', id);
    await replaceAllInvitations(
      { ...c, tenant, audit: auditAs(c, tenant, id), organization, invitedBy: null },
      { email, role: 'admin' },
    );
  });
}

export function setStatus(
  c: PlatformContext,
  id: string,
  status: 'active' | 'suspended',
): Promise<View> {
  return c.db.forOrganization(id, async (tenant) => {
    const before = await lockOrganization(tenant, id);
    if (!before) throw notFound();
    if (before.status === status) return present(before);
    const after = await repo.setStatus(tenant, id, status);
    await auditAs(
      c,
      tenant,
      id,
    )({
      action: status === 'suspended' ? 'organization.suspended' : 'organization.restored',
      recordType: 'organization',
      recordId: id,
      changes: { status: { from: before.status, to: status } },
    });
    return present(after);
  });
}
