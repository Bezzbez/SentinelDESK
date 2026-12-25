import type { home, ResponseOf } from '@sentineldesk/contracts';
import { can } from '../../core/permissions';
import { type Context, currentCaller, visibleTo } from '../projects/access';
import { listTasks } from '../tasks/repository';
import { countTasks, presentTasks, today } from '../tasks/service';
import * as repo from './repository';

const mostAttention = 10;
const mostNext = 5;

export async function getHome(c: Context): Promise<ResponseOf<typeof home.get>> {
  const caller = await currentCaller(c);
  // Once for the whole answer, so that midnight cannot fall between a number and its list.
  const now = await today(c);
  const manages = can(caller.role, 'project.manage');
  const find = (filters: Parameters<typeof listTasks>[3], most: number) =>
    listTasks(c.tenant, c.organization.id, visibleTo(caller), filters, now, null, most);

  const mine = await countTasks(c, caller, 'me', now);
  const everyone = manages ? await countTasks(c, caller, 'everyone', now) : null;
  const late = await find({ late: true, ownerId: manages ? undefined : caller.id }, mostAttention);
  const next = await find({ upcoming: true, ownerId: caller.id }, mostNext);

  return {
    mine,
    projects: everyone && {
      ...(await repo.countProjects(c.tenant, c.organization.id, caller, now)),
      tasks: everyone,
    },
    people: can(caller.role, 'member.manage')
      ? await repo.countPeople(c.tenant, c.organization.id)
      : null,
    attention: { total: (everyone ?? mine).late, tasks: await presentTasks(c, late, now) },
    next: await presentTasks(c, next, now),
  };
}
