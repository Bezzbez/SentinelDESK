import { dueSoonDays, type Priority, type TaskStatus } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import { addDays, fromDay } from '../../core/dates';
import type { Place } from '../../core/place';
import { canSeeProject } from '../projects/access';
import { person } from '../teams/people';

export const withPeople = { project: true, owner: person } as const;

export async function timeZoneOf(db: TenantDb, organizationId: string) {
  const { timeZone } = await db.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { timeZone: true },
  });
  return timeZone;
}

// ---------- Tasks ----------

export interface TaskFilters {
  project?: string | undefined;
  ownerId?: string | undefined;
  status?: TaskStatus | undefined;
  priority?: Priority | undefined;
  unfinished?: boolean | undefined;
  late?: boolean | undefined;
  dueSoon?: boolean | undefined;
  /** Unfinished and not late. */
  upcoming?: boolean | undefined;
  search?: string | undefined;
  /** More conditions, for the home page. */
  and?: Prisma.TaskWhereInput | undefined;
}

/** Every number and list of tasks goes through here, so that they always agree. */
const matching = (
  organizationId: string,
  visible: Prisma.ProjectWhereInput,
  filters: TaskFilters,
  today: string,
): Prisma.TaskWhereInput => {
  // Nobody can work on what is left in a project that has ended.
  const unfinished = { status: { not: 'done' }, project: { status: 'active' } } as const;
  return {
    organizationId,
    ownerId: filters.ownerId,
    status: filters.status,
    priority: filters.priority,
    AND: [
      { project: visible },
      { project: { slug: filters.project } },
      filters.unfinished ? unfinished : {},
      filters.late ? { ...unfinished, endsOn: { lt: fromDay(today) } } : {},
      filters.upcoming ? { ...unfinished, endsOn: { gte: fromDay(today) } } : {},
      filters.dueSoon
        ? {
            ...unfinished,
            endsOn: { gte: fromDay(today), lte: fromDay(addDays(today, dueSoonDays)) },
          }
        : {},
      // Prisma leaves the wildcards of LIKE as they are.
      filters.search
        ? { title: { contains: filters.search.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } }
        : {},
      filters.and ?? {},
    ],
  };
};

export const listTasks = (
  db: TenantDb,
  organizationId: string,
  visible: Prisma.ProjectWhereInput,
  filters: TaskFilters,
  today: string,
  after: Place | null,
  take: number,
) =>
  db.task.findMany({
    where: {
      AND: [
        matching(organizationId, visible, filters, today),
        after
          ? { endsOn: { gte: after.date }, NOT: { endsOn: after.date, id: { lte: after.id } } }
          : {},
      ],
    },
    include: withPeople,
    orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
    take,
  });

export const countTasks = (
  db: TenantDb,
  organizationId: string,
  visible: Prisma.ProjectWhereInput,
  filters: TaskFilters,
  today: string,
) => db.task.count({ where: matching(organizationId, visible, filters, today) });

export const findTask = (db: TenantDb, organizationId: string, id: string) =>
  db.task.findUniqueOrThrow({
    where: { organizationId_id: { organizationId, id } },
    include: withPeople,
  });
export type TaskRow = Awaited<ReturnType<typeof findTask>>;

export const findPossibleOwner = (
  db: TenantDb,
  organizationId: string,
  projectId: string,
  id: string,
) =>
  db.membership.findFirst({
    where: { organizationId, id, ...canSeeProject(projectId) },
    ...person,
  });

export const createTask = (db: TenantDb, data: Prisma.TaskUncheckedCreateInput) =>
  db.task.create({ data, include: withPeople });

export const updateTask = (
  db: TenantDb,
  organizationId: string,
  id: string,
  data: Prisma.TaskUncheckedUpdateInput,
) =>
  db.task.update({
    where: { organizationId_id: { organizationId, id } },
    data: { ...data, version: { increment: 1 } },
    include: withPeople,
  });

// ---------- Comments ----------

export const listComments = (
  db: TenantDb,
  organizationId: string,
  taskId: string,
  after: Place | null,
  take: number,
) =>
  db.comment.findMany({
    where: {
      organizationId,
      taskId,
      ...(after && {
        createdAt: { gte: after.date },
        NOT: { createdAt: after.date, id: { lte: after.id } },
      }),
    },
    include: { author: person },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take,
  });

export const findComment = (db: TenantDb, organizationId: string, id: string) =>
  db.comment.findUnique({
    where: { organizationId_id: { organizationId, id } },
    include: { author: person },
  });
export type CommentRow = NonNullable<Awaited<ReturnType<typeof findComment>>>;

export const createComment = (db: TenantDb, data: Prisma.CommentUncheckedCreateInput) =>
  db.comment.create({ data, include: { author: person } });

export const updateComment = (
  db: TenantDb,
  organizationId: string,
  id: string,
  data: { body: string; editedAt: Date } | { body: ''; deletedAt: Date },
) =>
  db.comment.update({
    where: { organizationId_id: { organizationId, id } },
    data: { ...data, version: { increment: 1 } },
    include: { author: person },
  });

// ---------- History ----------

export const listEvents = (
  db: TenantDb,
  organizationId: string,
  recordType: 'task' | 'finding',
  recordId: string,
  after: Place | null,
  take: number,
) =>
  db.auditEvent.findMany({
    where: {
      organizationId,
      recordType,
      recordId,
      ...(after && { at: { lte: after.date }, NOT: { at: after.date, id: { gte: after.id } } }),
    },
    orderBy: [{ at: 'desc' }, { id: 'desc' }],
    take,
  });
