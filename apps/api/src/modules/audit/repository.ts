import type { RecordKind } from '@sentineldesk/contracts';
import { type AuditEvent, Prisma, type TenantDb } from '@sentineldesk/database';
import type { Place } from '../../core/place';

export interface EventFilters {
  /** Only what this person did. */
  actorId?: string | undefined;
  /** Only events of these projects and the tasks in them, and of these other records. */
  about?: { projectIds: string[]; findingIds: string[]; assessmentIds: string[] } | undefined;
  kind?: RecordKind | undefined;
  recordId?: string | undefined;
  /** From this moment, and before this one. */
  since?: Date | undefined;
  until?: Date | undefined;
}

export type EventRow = Omit<AuditEvent, 'organizationId' | 'requestId'>;

/** All filters must hold. Dates travel as text, so that no connection setting can move them. */
export function listEvents(
  db: TenantDb,
  organizationId: string,
  filters: EventFilters[],
  after: Place | null,
  take: number,
) {
  const org = Prisma.sql`${organizationId}::uuid`;
  const only = filters.flatMap(({ actorId, about, kind, recordId, since, until }) => [
    actorId && Prisma.sql`e.actor_id = ${actorId}::uuid`,
    about &&
      Prisma.sql`(
        (e.record_type = 'project' and e.record_id = any(${about.projectIds}::uuid[]))
        or (e.record_type = 'finding' and e.record_id = any(${about.findingIds}::uuid[]))
        or (e.record_type = 'assessment' and e.record_id = any(${about.assessmentIds}::uuid[]))
        or (e.record_type = 'task' and e.record_id in (
          select id from task
          where organization_id = ${org} and project_id = any(${about.projectIds}::uuid[]))))`,
    kind && Prisma.sql`e.record_type = ${kind}`,
    recordId && Prisma.sql`e.record_id = ${recordId}::uuid`,
    since && Prisma.sql`e.at >= ${since.toISOString()}::timestamptz`,
    until && Prisma.sql`e.at < ${until.toISOString()}::timestamptz`,
  ]);
  const conditions = [
    Prisma.sql`e.organization_id = ${org}`,
    ...only.filter((condition) => typeof condition === 'object'),
    ...(after
      ? [Prisma.sql`(e.at, e.id) < (${after.date.toISOString()}::timestamptz, ${after.id}::uuid)`]
      : []),
  ];
  return db.$queryRaw<EventRow[]>`
    select e.id, e.at, e.actor_id as "actorId", e.actor_name as "actorName", e.action,
      e.record_type as "recordType", e.record_id as "recordId", e.changes, e.reason
    from audit_event e
    where ${Prisma.join(conditions, ' and ')}
    order by e.at desc, e.id desc
    limit ${take}`;
}
