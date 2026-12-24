import type { Priority, TaskStatus } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import { fromDay } from '../../core/dates';
import { canSeeProject } from '../projects/access';
import { person } from '../teams/people';
import type { Place } from './place';

const withPeople = { project: true, owner: person } as const;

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
  /** Today's date in the organization, to leave out what is not late. */
  lateOn?: string | undefined;
  search?: string | undefined;
}

export const listTasks = (
  db: TenantDb,
  organizationId: string,
  visible: Prisma.ProjectWhereInput,
  filters: TaskFilters,
  after: Place | null,
  take: number,
) =>
  db.task.findMany({
    where: {
      organizationId,
      ownerId: filters.ownerId,
      status: filters.status,
      priority: filters.priority,
      AND: [
        { project: visible },
        { project: { slug: filters.project } },
        // Nobody can work on what is left in a project that has ended.
        filters.unfinished ? { status: { not: 'done' }, project: { status: 'active' } } : {},
        filters.lateOn
          ? {
              status: { not: 'done' },
              endsOn: { lt: fromDay(filters.lateOn) },
              project: { status: 'active' },
            }
          : {},
        // Prisma leaves the wildcards of LIKE as they are.
        filters.search
          ? {
              title: { contains: filters.search.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' },
            }
          : {},
        after
          ? { endsOn: { gte: after.date }, NOT: { endsOn: after.date, id: { lte: after.id } } }
          : {},
      ],
    },
    include: withPeople,
    orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
    take,
  });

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
  taskId: string,
  after: Place | null,
  take: number,
) =>
  db.auditEvent.findMany({
    where: {
      organizationId,
      recordType: 'task',
      recordId: taskId,
      ...(after && { at: { lte: after.date }, NOT: { at: after.date, id: { gte: after.id } } }),
    },
    orderBy: [{ at: 'desc' }, { id: 'desc' }],
    take,
  });
export type EventRow = Awaited<ReturnType<typeof listEvents>>[number];

/** What the people behind these events are called today. */
export async function namesOf(db: TenantDb, organizationId: string, events: EventRow[]) {
  const people = await db.membership.findMany({
    where: { organizationId, id: { in: events.flatMap(({ actorId }) => actorId ?? []) } },
    select: { id: true, user: { select: { name: true } } },
  });
  return new Map(people.map(({ id, user }) => [id, user.name]));
}
