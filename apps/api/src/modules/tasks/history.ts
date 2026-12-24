import { HistoryEvent, type QueryOf, type ResponseOf, type tasks } from '@sentineldesk/contracts';
import { z } from 'zod';
import { toPage } from '../../core/paging';
import { type Context, openTask } from '../projects/access';
import { placeOf, toPlace } from './place';
import * as repo from './repository';
import type { EventRow } from './repository';

/** Not strict: the ids next to the names are for investigations, not for this page. */
const Change = z.object(HistoryEvent.shape.changes.valueType.shape);

/** Audit rows are kept for ever, so older or other shapes will be among them. They are left out. */
const readable = (changes: unknown): HistoryEvent['changes'] =>
  Object.fromEntries(
    Object.entries(changes ?? {}).flatMap(([field, value]) => {
      const { success, data } = Change.safeParse(value);
      return success ? [[field, data]] : [];
    }),
  );

/** Anyone can take the name of someone else for a moment. This shows who it was. */
const nameNow = (row: EventRow, names: Map<string, string>) => {
  const now = names.get(row.actorId ?? '');
  return now === undefined || now === row.actorName ? null : now;
};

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
  const namesNow = await repo.namesOf(c.tenant, c.organization.id, page);
  return {
    events: page.map((row) => ({
      id: row.id,
      at: row.at.toISOString(),
      actor: row.actorName,
      actorNow: nameNow(row, namesNow),
      action: row.action,
      changes: readable(row.changes),
    })),
    next,
  };
}
