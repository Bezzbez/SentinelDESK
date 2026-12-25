import type { Context } from '../projects/access';
import { create, hasUnread } from './repository';

/**
 * Tells someone what another person did, in the same transaction. Nobody hears about themselves,
 * and nobody can fill another's list: ten comments on one task are one notification until it is read.
 */
export async function notify(
  c: Context,
  recipientId: string,
  kind: 'assigned' | 'comment',
  taskId: string,
): Promise<void> {
  if (recipientId === c.membership.id) return;
  const news = {
    organizationId: c.organization.id,
    recipientId,
    kind,
    taskId,
    actorId: c.membership.id,
  };
  if (!(await hasUnread(c.tenant, news))) await create(c.tenant, news);
}
