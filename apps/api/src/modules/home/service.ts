import type { home, ResponseOf } from '@sentineldesk/contracts';
import { can } from '../../core/permissions';
import { type Context, currentCaller, visibleTo } from '../projects/access';
import { listTasks } from '../tasks/repository';
import { countTasks, presentTasks, today } from '../tasks/service';
import { countOpen, findAttention, findConflicts } from './attention';
import * as repo from './repository';

const mostNext = 5;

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
    null,
    mostNext,
  );

  return {
    mine,
    projects: everyone && {
      ...(await repo.countProjects(c.tenant, c.organization.id, caller, now)),
      tasks: everyone,
    },
    people: can(caller.role, 'member.manage')
      ? await repo.countPeople(c.tenant, c.organization.id)
      : null,
    findings: await countOpen(c, caller),
    attention: await findAttention(c, caller, now),
    conflicts: await findConflicts(c, caller, now),
    next: await presentTasks(c, next, now),
  };
}
