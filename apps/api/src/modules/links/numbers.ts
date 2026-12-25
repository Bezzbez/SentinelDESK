import type { Severity } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import { fromDay } from '../../core/dates';
import { isOpen } from './access';

/** Labels worked out from tasks and findings together: docs/product-spec.md. */

/**
 * R8: open, and due before its task ends. A task with an open finding is never done, and nothing
 * is planned any more in a project that has ended. The queries below say the same in SQL.
 */
export const inConflict = (db: TenantDb) =>
  ({
    ...isOpen,
    task: { status: { not: 'done' }, project: { status: 'active' } },
    dueOn: { lt: db.finding.fields.taskEndsOn },
  }) satisfies Prisma.FindingWhereInput;

const openCritical = { ...isOpen, severity: 'critical' } as const;
export const isBlocked = {
  tasks: { some: { findings: { some: openCritical } } },
} satisfies Prisma.ProjectWhereInput;

/** `today` is a day such as 2026-12-24. */
export const isAtRisk = (db: TenantDb, today: string) =>
  ({
    status: 'active',
    NOT: isBlocked,
    tasks: {
      some: {
        status: { not: 'done' },
        OR: [
          { endsOn: { lt: fromDay(today) } },
          { findings: { some: { ...isOpen, dueOn: { lt: db.finding.fields.taskEndsOn } } } },
        ],
      },
    },
  }) satisfies Prisma.ProjectWhereInput;

export interface TaskFindings {
  taskId: string;
  open: number;
  worst: Severity;
  conflictOn: Date | null;
}
/** One query for all the tasks of a page. Tasks without open findings are left out. */
export const findingsOfTasks = (db: TenantDb, organizationId: string, taskIds: string[]) =>
  db.$queryRaw<TaskFindings[]>`
    select f.task_id as "taskId", count(*)::int as open, min(f.severity)::text as worst,
      min(f.due_on) filter (where f.due_on < f.task_ends_on and p.status = 'active')
        as "conflictOn"
    from finding f
      join task t on t.organization_id = f.organization_id and t.id = f.task_id
      join project p on p.organization_id = t.organization_id and p.id = t.project_id
    where f.organization_id = ${organizationId}::uuid and f.task_id = any(${taskIds}::uuid[])
      and f.status <> 'closed'
    group by f.task_id`;

export interface ProjectFindings {
  projectId: string;
  open: number;
  critical: number;
  conflicts: number;
}
export const findingsOfProjects = (db: TenantDb, organizationId: string, projectIds: string[]) =>
  db.$queryRaw<ProjectFindings[]>`
    select t.project_id as "projectId", count(*)::int as open,
      count(*) filter (where f.severity = 'critical')::int as critical,
      count(*) filter (where f.due_on < f.task_ends_on and p.status = 'active')::int as conflicts
    from finding f
      join task t on t.organization_id = f.organization_id and t.id = f.task_id
      join project p on p.organization_id = t.organization_id and p.id = t.project_id
    where f.organization_id = ${organizationId}::uuid
      and t.project_id = any(${projectIds}::uuid[]) and f.status <> 'closed'
    group by t.project_id`;
