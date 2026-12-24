import type { TenantDb } from '@sentineldesk/database';

/** What an answer needs to know about someone. Never an email address. */
export const person = {
  select: { id: true, status: true, user: { select: { name: true, status: true } } },
} as const;
export const byName = [
  { membership: { user: { name: 'asc' } } },
  { membershipId: 'asc' },
] as const satisfies object[];
const members = {
  members: { select: { membership: person }, orderBy: [...byName] },
};

export const findPeople = (db: TenantDb, organizationId: string, ids: string[]) =>
  db.membership.findMany({
    where: { organizationId, id: { in: ids } },
    ...person,
    orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
  });
export type PersonRow = Awaited<ReturnType<typeof findPeople>>[number];

export const listTeams = (db: TenantDb, organizationId: string) =>
  db.team.findMany({
    where: { organizationId },
    include: members,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
export type TeamRow = Awaited<ReturnType<typeof listTeams>>[number];

/** Nobody else can change or delete the team, or give it a project, until this request ends. */
export async function lockTeam(db: TenantDb, organizationId: string, id: string) {
  await db.$queryRaw`
    select id from team
    where organization_id = ${organizationId}::uuid and id = ${id}::uuid for update`;
  return db.team.findUnique({
    where: { organizationId_id: { organizationId, id } },
    include: members,
  });
}

/** Keeps the teams from being deleted while a project is being given to them. */
export async function findTeams(db: TenantDb, organizationId: string, ids: string[]) {
  await db.$queryRaw`
    select id from team
    where organization_id = ${organizationId}::uuid and id = any(${ids}::uuid[])
    order by id for key share`;
  return db.team.findMany({
    where: { organizationId, id: { in: ids } },
    select: { id: true, name: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
}

export const createTeam = (db: TenantDb, organizationId: string, name: string) =>
  db.team.create({ data: { organizationId, name } });

export const addMembers = (
  db: TenantDb,
  organizationId: string,
  teamId: string,
  membershipIds: string[],
) =>
  db.teamMember.createMany({
    data: membershipIds.map((membershipId) => ({ organizationId, teamId, membershipId })),
  });

export const removeMembers = (
  db: TenantDb,
  organizationId: string,
  teamId: string,
  membershipIds: string[],
) =>
  db.teamMember.deleteMany({
    where: { organizationId, teamId, membershipId: { in: membershipIds } },
  });

/** Also called when only the members changed, to raise the version. */
export const updateTeam = (
  db: TenantDb,
  organizationId: string,
  id: string,
  data: { name?: string } = {},
) =>
  db.team.update({
    where: { organizationId_id: { organizationId, id } },
    data: { ...data, version: { increment: 1 } },
    include: members,
  });

export const listProjectsOf = (db: TenantDb, organizationId: string, teamId: string) =>
  db.project.findMany({
    where: { organizationId, teams: { some: { teamId } } },
    select: { name: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });

export const deleteTeam = (db: TenantDb, organizationId: string, id: string) =>
  db.team.delete({ where: { organizationId_id: { organizationId, id } } });
