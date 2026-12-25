import type { TenantDb } from '@sentineldesk/database';
import type { NamePlace } from '../../core/place';
import { contains, wordsOf } from '../../core/search';

export const listOrganizations = (
  db: Pick<TenantDb, 'organization'>,
  search: string | undefined,
  take: number,
  after: NamePlace | null,
) =>
  db.organization.findMany({
    where: {
      AND: wordsOf(search).map((word) => ({
        OR: [{ name: contains(word) }, { slug: contains(word) }],
      })),
      ...(after && {
        OR: [{ name: { gt: after.name } }, { name: after.name, id: { gt: after.id } }],
      }),
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take,
  });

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
