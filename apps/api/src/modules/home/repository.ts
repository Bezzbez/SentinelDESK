import type { TenantDb } from '@sentineldesk/database';
import { type Caller, visibleTo } from '../projects/access';
import { isAtRisk, isBlocked } from '../links/numbers';

export async function countProjects(
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  today: string,
) {
  const visible = { organizationId, ...visibleTo(caller) };
  return {
    active: await db.project.count({ where: { ...visible, status: 'active' } }),
    blocked: await db.project.count({ where: { AND: [visible, { status: 'active' }, isBlocked] } }),
    atRisk: await db.project.count({ where: { AND: [visible, isAtRisk(db, today)] } }),
  };
}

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
