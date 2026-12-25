import type { QueryOf, ResponseOf, tasks } from '@sentineldesk/contracts';
import { toPage } from '../../core/paging';
import { placeOf, toPlace } from '../../core/place';
import { presentEvents } from '../audit/present';
import { type Context, openTask } from '../projects/access';
import * as repo from './repository';

export async function listHistory(
  c: Context,
  taskId: string,
  { cursor, limit }: QueryOf<typeof tasks.history>,
): Promise<ResponseOf<typeof tasks.history>> {
  const { caller } = await openTask(c, taskId, { permission: 'task.read' });
  const rows = await repo.listEvents(
    c.tenant,
    c.organization.id,
    'task',
    taskId,
    toPlace(cursor),
    limit + 1,
  );
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.at, row.id));
  return { events: await presentEvents(c, caller, page), next };
}
