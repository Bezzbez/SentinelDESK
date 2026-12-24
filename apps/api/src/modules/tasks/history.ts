import { HistoryEvent, type QueryOf, type ResponseOf, type tasks } from '@sentineldesk/contracts';
import { toPage } from '../../core/paging';
import { type Context, openTask } from '../projects/access';
import { placeOf, toPlace } from './place';
import * as repo from './repository';

const Change = HistoryEvent.shape.changes.valueType;

/** Audit rows are kept for ever, so older or other shapes will be among them. They are left out. */
const readable = (changes: unknown): HistoryEvent['changes'] =>
  Object.fromEntries(
    Object.entries(changes ?? {}).flatMap(([field, value]) => {
      const { success, data } = Change.safeParse(value);
      return success ? [[field, data]] : [];
    }),
  );

export async function listHistory(
  c: Context,
  taskId: string,
  { cursor, limit }: QueryOf<typeof tasks.history>,
): Promise<ResponseOf<typeof tasks.history>> {
  await openTask(c, taskId, { permission: 'task.read' });
  const rows = await repo.listEvents(
    c.tenant,
    c.organization.id,
    taskId,
    toPlace(cursor),
    limit + 1,
  );
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.at, row.id));
  return {
    events: page.map((row) => ({
      id: row.id,
      at: row.at.toISOString(),
      actor: row.actorName,
      action: row.action,
      changes: readable(row.changes),
    })),
    next,
  };
}
