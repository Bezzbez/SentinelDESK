import type { TenantDb } from '@sentineldesk/database';
import { createTeam, type Harness } from '../organizations/testing';
import { whileLocked } from '../projects/testing';

export type Scene = Awaited<ReturnType<typeof createScene>>;

/** One project with a task. The member owns it, the colleague only sees it, the others see nothing. */
export async function createScene(h: Harness) {
  const team = await createTeam(h);
  const [colleague, otherManager, otherMember] = await Promise.all([
    h.createPerson(team.org, 'member'),
    h.createPerson(team.org, 'manager'),
    h.createPerson(team.org, 'member'),
  ]);
  const project = await h.createProject(team.org, team.manager, [team.member, colleague]);
  const task = await h.createTask(team.org, project, team.member);
  const inOrg = <T>(run: (t: TenantDb) => Promise<T>) => h.db.forOrganization(team.org.id, run);
  return {
    ...team,
    colleague,
    otherManager,
    otherMember,
    project,
    task,
    inOrg,
    base: `/orgs/${team.org.slug}`,
    url: `/orgs/${team.org.slug}/tasks/${task.id}`,
    taskNow: () => inOrg((t) => t.task.findUniqueOrThrow({ where: { id: task.id } })),
    setProject: (status: 'active' | 'completed' | 'archived') =>
      inOrg((t) => t.project.update({ where: { id: project.id }, data: { status } })),
    leave: (person: { membershipId: string }) =>
      inOrg((t) => t.projectMember.deleteMany({ where: { membershipId: person.membershipId } })),
    /** Every request waits for the project first. `meanwhile` is saved just before they go on. */
    allAtOnce: <T>(start: (() => Promise<T>)[], meanwhile?: (t: TenantDb) => Promise<unknown>) =>
      whileLocked(h, team.org, 'project', project.id, start, meanwhile),
  };
}
