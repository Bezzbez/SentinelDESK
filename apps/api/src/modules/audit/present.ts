import { HistoryEvent } from '@sentineldesk/contracts';
import type { AuditEvent } from '@sentineldesk/database';
import { z } from 'zod';
import type { Context } from '../projects/access';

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

type Row = Pick<AuditEvent, 'id' | 'at' | 'actorId' | 'actorName' | 'action' | 'changes'>;

/** What the history of a task and the audit trail say about an event. Decides nothing about access. */
export async function presentEvents(c: Context, rows: Row[]): Promise<HistoryEvent[]> {
  const people = await c.tenant.membership.findMany({
    where: {
      organizationId: c.organization.id,
      id: { in: rows.flatMap(({ actorId }) => actorId ?? []) },
    },
    select: { id: true, user: { select: { name: true } } },
  });
  const names = new Map(people.map(({ id, user }) => [id, user.name]));
  return rows.map((row) => {
    // Anyone can take the name of someone else for a moment. This shows who it was.
    const now = names.get(row.actorId ?? '');
    return {
      id: row.id,
      at: row.at.toISOString(),
      actor: row.actorName,
      actorNow: now === undefined || now === row.actorName ? null : now,
      action: row.action,
      changes: readable(row.changes),
    };
  });
}
