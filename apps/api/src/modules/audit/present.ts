import { HistoryEvent } from '@sentineldesk/contracts';
import type { AuditEvent } from '@sentineldesk/database';
import { z } from 'zod';
import { type Caller, type Context, visibleTo } from '../projects/access';

/** Not strict: the ids next to the names are for investigations, not for the pages. */
const Change = z.object(HistoryEvent.shape.changes.valueType.shape);

/** Audit rows are kept for ever, so older or other shapes will be among them. They are left out. */
const readable = (changes: unknown): HistoryEvent['changes'] =>
  Object.fromEntries(
    Object.entries(changes ?? {}).flatMap(([field, value]) => {
      const { success, data } = Change.safeParse(value);
      return success ? [[field, data]] : [];
    }),
  );

type Row = Pick<
  AuditEvent,
  'id' | 'at' | 'actorId' | 'actorName' | 'action' | 'recordType' | 'changes' | 'reason'
>;

const Ids = z.object({
  task: z.object({ fromIds: z.array(z.uuid()), toIds: z.array(z.uuid()) }),
});
const tasksIn = ({ recordType, changes }: Row) => {
  const { data } = Ids.safeParse(changes);
  return recordType === 'finding' && data ? [...data.task.fromIds, ...data.task.toIds] : [];
};

/** What the history of a task and the audit trail say about an event. Whether the reader may see the record is decided before. */
export async function presentEvents(
  c: Context,
  caller: Caller,
  rows: Row[],
): Promise<HistoryEvent[]> {
  if (!rows.length) return [];
  const people = await c.tenant.membership.findMany({
    where: {
      organizationId: c.organization.id,
      id: { in: rows.flatMap(({ actorId }) => actorId ?? []) },
    },
    select: { id: true, user: { select: { name: true } } },
  });
  // Someone can see a finding without seeing the project that fixes it, so the names of its tasks
  // are shown only to those who can open them.
  const taskIds = rows.flatMap(tasksIn);
  const tasks = taskIds.length
    ? await c.tenant.task.findMany({
        where: {
          organizationId: c.organization.id,
          id: { in: taskIds },
          project: visibleTo(caller),
        },
        select: { id: true },
      })
    : [];
  const seen = new Set(tasks.map(({ id }) => id));
  const names = new Map(people.map(({ id, user }) => [id, user.name]));
  return rows.map((row) => {
    // Anyone can take the name of someone else for a moment. This shows who it was.
    const now = names.get(row.actorId ?? '');
    const changes = readable(row.changes);
    if (tasksIn(row).some((id) => !seen.has(id))) delete changes.task;
    return {
      id: row.id,
      at: row.at.toISOString(),
      actor: row.actorName,
      actorNow: now === undefined || now === row.actorName ? null : now,
      action: row.action,
      changes,
      reason: row.reason,
    };
  });
}
