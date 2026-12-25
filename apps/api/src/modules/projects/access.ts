import type { Role } from '@sentineldesk/contracts';
import { Prisma, type TenantDb } from '@sentineldesk/database';
import { conflict, notAllowed, notFound } from '../../core/errors';
import { can, type Permission } from '../../core/permissions';
import type { InOrganization } from '../../core/route';

/**
 * The only way to a project, a task or a comment. docs/permissions.md asks the questions in this
 * order: can the person see it (404), does their role allow it (403), is it possible now (409)?
 */
export type Context = Omit<InOrganization<unknown>, 'params' | 'query' | 'body'>;
export interface Caller {
  id: string;
  role: Role;
}

/** Admins see every project. Others see the ones they were added to, directly or through a team. */
export const visibleTo = ({ id, role }: Caller): Prisma.ProjectWhereInput =>
  role === 'admin'
    ? {}
    : {
        OR: [
          { members: { some: { membershipId: id } } },
          { teams: { some: { team: { members: { some: { membershipId: id } } } } } },
        ],
      };

/** The other direction: everyone who can see this project now, and so can own a task in it. */
export const canSeeProject = (projectId: string): Prisma.MembershipWhereInput => ({
  status: 'active',
  user: { status: 'active' },
  OR: [
    { role: 'admin' },
    { projects: { some: { projectId } } },
    { teams: { some: { team: { projects: { some: { projectId } } } } } },
  ],
});

/** The same rule as canSeeProject, for the owners (m, u) of many tasks (t) in one query. */
export const ownerHasAccess = Prisma.sql`(
  m.status = 'active' and u.status = 'active'
  and (
    m.role = 'admin'
    or exists (
      select 1 from project_member pm
      where pm.organization_id = t.organization_id
        and pm.project_id = t.project_id and pm.membership_id = m.id)
    or exists (
      select 1 from project_team pt
        join team_member tm
          on tm.organization_id = pt.organization_id and tm.team_id = pt.team_id
      where pt.organization_id = t.organization_id
        and pt.project_id = t.project_id and tm.membership_id = m.id)))`;

/** Which of these tasks have an owner who can still see the project. */
export async function ownersWithAccess(
  db: TenantDb,
  organizationId: string,
  tasks: { id: string }[],
): Promise<Set<string>> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    select t.id from task t
      join membership m on m.organization_id = t.organization_id and m.id = t.owner_id
      join "user" u on u.id = m.user_id
    where t.organization_id = ${organizationId}::uuid
      and t.id = any(${tasks.map((task) => task.id)}::uuid[])
      and ${ownerHasAccess}`;
  return new Set(rows.map((row) => row.id));
}

/**
 * Roles, suspensions and teams stay as they are until this change is saved: whoever changes those
 * locks the organization `for update`. Always the first lock, before projects and tasks.
 */
export const holdAccess = ({ tenant, organization }: Context) =>
  tenant.$queryRaw`select id from organization where id = ${organization.id}::uuid for key share`;

/** Read again inside the transaction: the role may have changed since the request began. */
export async function currentCaller({
  tenant,
  organization,
  membership,
}: Context): Promise<Caller> {
  const now = await tenant.membership.findFirst({
    where: { organizationId: organization.id, id: membership.id, status: 'active' },
    select: { id: true, role: true },
  });
  if (!now) throw notFound();
  return now;
}

interface Needs {
  permission: Permission;
  /** For changes. Projects are locked before tasks, everywhere: docs/data-model.md, "Locking". */
  lock?: boolean;
}

export async function openProject(c: Context, slug: string, { permission, lock }: Needs) {
  if (lock) {
    await holdAccess(c);
    await c.tenant.$queryRaw`
      select id from project
      where organization_id = ${c.organization.id}::uuid and slug = ${slug} for update`;
  }
  const caller = await currentCaller(c);
  const project = await c.tenant.project.findFirst({
    where: { organizationId: c.organization.id, slug, ...visibleTo(caller) },
  });
  if (!project) throw notFound();
  if (!can(caller.role, permission)) throw notAllowed();
  return { project, caller };
}

/**
 * Task changes share the project lock, so they can happen side by side, but never while the
 * project itself is being completed or its people are changing.
 */
export async function openTask(c: Context, id: string, { permission, lock }: Needs) {
  if (lock) {
    await holdAccess(c);
    await c.tenant.$queryRaw`
      select p.id from project p join task t
        on t.organization_id = p.organization_id and t.project_id = p.id
      where t.organization_id = ${c.organization.id}::uuid and t.id = ${id}::uuid
      for share of p`;
    await c.tenant.$queryRaw`
      select id from task
      where organization_id = ${c.organization.id}::uuid and id = ${id}::uuid for update`;
  }
  const caller = await currentCaller(c);
  const task = await c.tenant.task.findFirst({
    where: { organizationId: c.organization.id, id, project: visibleTo(caller) },
    include: { project: true },
  });
  if (!task) throw notFound();
  if (!can(caller.role, permission)) throw notAllowed();
  return { task, caller };
}

/** Call after openProject or openTask. Finished work stays as it was until someone reopens it. */
export function requireActive(project: { status: string }) {
  if (project.status === 'active') return;
  throw conflict(
    'PROJECT_NOT_ACTIVE',
    'This project is not active. Reopen it before changing anything in it.',
  );
}
