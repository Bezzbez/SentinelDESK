import type { TenantDb } from '@sentineldesk/database';
import { type Caller, visibleTo } from '../projects/access';

export const countActiveProjects = (db: TenantDb, organizationId: string, caller: Caller) =>
  db.project.count({ where: { organizationId, status: 'active', ...visibleTo(caller) } });

/** The same rules as the People page. */
export async function countPeople(db: TenantDb, organizationId: string) {
  return {
    active: await db.membership.count({ where: { organizationId, status: 'active' } }),
    suspended: await db.membership.count({
      where: { organizationId, status: 'suspended', leftAt: null },
    }),
    openInvitations: await db.invitation.count({
      where: { organizationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    }),
  };
}
