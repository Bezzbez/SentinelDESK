import type { home, ResponseOf } from '@sentineldesk/contracts';
import { can } from '../../core/permissions';
import { eventsFor } from '../audit/service';
import { type Context, currentCaller, visibleTo } from '../projects/access';
import { listByTrouble } from '../projects/service';
import { listTasks } from '../tasks/repository';
import { countTasks, today } from '../tasks/service';
import { countOpen, findWork } from './attention';
import * as repo from './repository';

const mostNext = 5;
const mostProjects = 5;
const mostRecent = 4;

export async function getHome(c: Context): Promise<ResponseOf<typeof home.get>> {
  const caller = await currentCaller(c);
  // Once for the whole answer, so that midnight cannot fall between a number and its list.
  const now = await today(c);
  const manages = can(caller.role, 'project.manage');

  const mine = await countTasks(c, caller, 'me', now);
  const everyone = manages ? await countTasks(c, caller, 'everyone', now) : null;
  const next = await listTasks(
    c.tenant,
    c.organization.id,
    visibleTo(caller),
    { upcoming: true, ownerId: caller.id },
    now,
    mostNext,
  );
  const { blocked, atRisk, projects } = await listByTrouble(c, caller, now, mostProjects);

  return {
    mine,
    projects: everyone && {
      active: await repo.countActiveProjects(c.tenant, c.organization.id, caller),
      blocked,
      atRisk,
      tasks: everyone,
    },
    people: can(caller.role, 'member.manage')
      ? await repo.countPeople(c.tenant, c.organization.id)
      : null,
    progress: projects,
    recent: (await eventsFor(c, caller, { limit: mostRecent })).events,
    findings: await countOpen(c, caller),
    ...(await findWork(c, caller, next, now)),
  };
}
