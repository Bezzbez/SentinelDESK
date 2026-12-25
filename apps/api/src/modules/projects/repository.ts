import { fromDay } from '../../core/dates';
import type { ProjectStatus } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import { byName, person } from '../teams/people';
import { canSeeProject } from './access';
import { firstFree } from './slug';

const withLead = { lead: person } as const;

/** An active project with a late task. `today` is a day such as 2026-12-24. */
export const isAtRisk = (today: string) =>
  ({
    status: 'active',
    tasks: { some: { status: { not: 'done' }, endsOn: { lt: fromDay(today) } } },
  }) satisfies Prisma.ProjectWhereInput;

export const listProjects = (
  db: TenantDb,
  organizationId: string,
  visible: Prisma.ProjectWhereInput,
  {
    status,
    atRiskOn,
    after,
    take,
  }: { status: ProjectStatus; atRiskOn: string | null; after: Place | null; take: number },
) =>
  db.project.findMany({
    where: {
      organizationId,
      status,
      AND: [
        visible,
        atRiskOn ? isAtRisk(atRiskOn) : {},
        // The database compares names here exactly as it sorts them below.
        after
          ? { OR: [{ name: { gt: after.name } }, { name: after.name, id: { gt: after.id } }] }
          : {},
      ],
    },
    include: withLead,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take,
  });
export type ProjectRow = Awaited<ReturnType<typeof listProjects>>[number];
export interface Place {
  id: string;
  name: string;
}

export const findPlace = (
  db: TenantDb,
  organizationId: string,
  visible: Prisma.ProjectWhereInput,
  id: string,
): Promise<Place | null> =>
  db.project.findFirst({
    where: { organizationId, id, ...visible },
    select: { id: true, name: true },
  });

export const findDetails = (db: TenantDb, organizationId: string, id: string) =>
  db.project.findUniqueOrThrow({
    where: { organizationId_id: { organizationId, id } },
    include: {
      ...withLead,
      members: { select: { membership: person }, orderBy: [...byName] },
      teams: {
        select: { team: { select: { id: true, name: true } } },
        orderBy: [{ team: { name: 'asc' } }, { teamId: 'asc' }],
      },
    },
  });
export type DetailsRow = Awaited<ReturnType<typeof findDetails>>;

export const listPeople = (db: TenantDb, organizationId: string, projectId: string) =>
  db.membership.findMany({
    where: { organizationId, ...canSeeProject(projectId) },
    ...person,
    orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
  });

export const findTimeZone = async (db: TenantDb, id: string) =>
  (await db.organization.findUniqueOrThrow({ where: { id }, select: { timeZone: true } })).timeZone;

interface TaskCounts {
  projectId: string;
  total: number;
  done: number;
  late: number;
}
/** One query for all the projects. `today` is a day such as 2026-12-24. */
export const countTasks = (
  db: TenantDb,
  organizationId: string,
  projectIds: string[],
  today: string,
) =>
  db.$queryRaw<TaskCounts[]>`
    select project_id as "projectId",
      count(*)::int as total,
      count(*) filter (where status = 'done')::int as done,
      count(*) filter (where status <> 'done' and ends_on < ${today}::date)::int as late
    from task
    where organization_id = ${organizationId}::uuid and project_id = any(${projectIds}::uuid[])
    group by project_id`;

/**
 * Someone else may take the same address at the same moment. The insert then waits for them and
 * adds nothing, and the next round sees their project.
 */
export async function createProject(
  db: TenantDb,
  slug: string,
  data: Omit<Prisma.ProjectCreateManyInput, 'slug'>,
) {
  for (;;) {
    const similar = await db.project.findMany({
      where: { organizationId: data.organizationId, slug: { startsWith: slug } },
      select: { slug: true },
    });
    const free = firstFree(slug, new Set(similar.map((row) => row.slug)));
    const [project] = await db.project.createManyAndReturn({
      data: { ...data, slug: free },
      skipDuplicates: true,
    });
    if (project) return project;
  }
}

/** Also called when only the people changed, to raise the version. */
export const updateProject = (
  db: TenantDb,
  organizationId: string,
  id: string,
  data: Prisma.ProjectUncheckedUpdateInput = {},
) =>
  db.project.update({
    where: { organizationId_id: { organizationId, id } },
    data: { ...data, version: { increment: 1 } },
  });

export const addMembers = (
  db: TenantDb,
  organizationId: string,
  projectId: string,
  membershipIds: string[],
) =>
  db.projectMember.createMany({
    data: membershipIds.map((membershipId) => ({ organizationId, projectId, membershipId })),
  });

export const removeMembers = (
  db: TenantDb,
  organizationId: string,
  projectId: string,
  membershipIds: string[],
) =>
  db.projectMember.deleteMany({
    where: { organizationId, projectId, membershipId: { in: membershipIds } },
  });

export const addTeams = (
  db: TenantDb,
  organizationId: string,
  projectId: string,
  teamIds: string[],
) =>
  db.projectTeam.createMany({
    data: teamIds.map((teamId) => ({ organizationId, projectId, teamId })),
  });

export const removeTeams = (
  db: TenantDb,
  organizationId: string,
  projectId: string,
  teamIds: string[],
) => db.projectTeam.deleteMany({ where: { organizationId, projectId, teamId: { in: teamIds } } });
