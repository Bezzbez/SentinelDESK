import type { TenantDb } from '@sentineldesk/database';

export const listOrganizations = (db: Pick<TenantDb, 'organization'>) =>
  db.organization.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] });

/** Null when the slug is taken. */
export async function createOrganization(
  db: TenantDb,
  data: { id: string; name: string; slug: string },
) {
  const [organization] = await db.organization.createManyAndReturn({ data, skipDuplicates: true });
  return organization ?? null;
}

export const setStatus = (db: TenantDb, id: string, status: 'active' | 'suspended') =>
  db.organization.update({ where: { id }, data: { status, version: { increment: 1 } } });
