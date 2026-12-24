import type { Role } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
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

interface Owned {
  ownerId: string;
  projectId: string;
}

/**
 * Tells whether the owner of a task on this page can still see its project. The same rule as
 * canSeeProject, which asks about one project and would be slow for a page with a hundred.
 */
export async function ownersWithAccess(db: TenantDb, organizationId: string, tasks: Owned[]) {
  const onPage = {
    where: { projectId: { in: tasks.map((task) => task.projectId) } },
    select: { projectId: true },
  };
  const owners = await db.membership.findMany({
    where: {
      organizationId,
      id: { in: tasks.map((task) => task.ownerId) },
      status: 'active',
      user: { status: 'active' },
    },
    select: {
      id: true,
      role: true,
      projects: onPage,
      teams: { select: { team: { select: { projects: onPage } } } },
    },
  });
  const byId = new Map(owners.map((owner) => [owner.id, owner]));
  return ({ ownerId, projectId }: Owned) => {
    const owner = byId.get(ownerId);
    if (!owner) return false;
    const links = [...owner.projects, ...owner.teams.flatMap(({ team }) => team.projects)];
    return owner.role === 'admin' || links.some((link) => link.projectId === projectId);
  };
}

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
  if (lock)
    await c.tenant.$queryRaw`
      select id from project
      where organization_id = ${c.organization.id}::uuid and slug = ${slug} for update`;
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
