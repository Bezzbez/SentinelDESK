import type { Context } from '../projects/access';
import { create } from './repository';

/** Tells someone what another person did, in the same transaction. Nobody hears about themselves. */
export async function notify(
  c: Context,
  recipientId: string,
  kind: 'assigned' | 'comment',
  taskId: string,
): Promise<void> {
  if (recipientId === c.membership.id) return;
  await create(c.tenant, {
    organizationId: c.organization.id,
    recipientId,
    kind,
    taskId,
    actorId: c.membership.id,
  });
}
