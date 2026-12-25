import type { TenantDb } from '@sentineldesk/database';
import { fromDay } from '../../core/dates';
import { type Caller, visibleTo } from '../projects/access';

export async function countProjects(
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  today: string,
) {
  const active = { organizationId, status: 'active', ...visibleTo(caller) } as const;
  const late = { status: { not: 'done' }, endsOn: { lt: fromDay(today) } } as const;
  return {
    active: await db.project.count({ where: active }),
    atRisk: await db.project.count({ where: { ...active, tasks: { some: late } } }),
  };
}

/** The same rules as the People page. */
export async function countPeople(db: TenantDb, organizationId: string) {
  return {
    active: await db.membership.count({ where: { organizationId, status: 'active' } }),
    suspended: await db.membership.count({ where: { organizationId, status: 'suspended' } }),
    openInvitations: await db.invitation.count({
      where: { organizationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    }),
  };
}
