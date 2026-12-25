import { type Context } from '../projects/access';
import { notify } from '../notifications/notify';

type FindingNews =
  'finding_assigned' | 'retest_wanted' | 'retest_failed' | 'finding_closed' | 'finding_reopened';

export const notifyFinding = (c: Context, recipientId: string, kind: FindingNews, id: string) =>
  notify(c, recipientId, kind, { findingId: id });

/**
 * Asks the people who may test it: participants who did not work on the fix (R5). When there is
 * nobody like that, the admins hear about it, because otherwise it would wait for ever.
 */
export async function notifyTesters(
  c: Context,
  { id, cycle, assessmentId }: { id: string; cycle: number; assessmentId: string },
) {
  const free = {
    organizationId: c.organization.id,
    status: 'active',
    user: { status: 'active' },
    involvements: { none: { findingId: id, cycle } },
  } as const;
  const find = (where: object) =>
    c.tenant.membership.findMany({
      where: { ...free, ...where },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
  const participants = await find({ assessments: { some: { assessmentId } } });
  for (const person of participants.length ? participants : await find({ role: 'admin' }))
    await notifyFinding(c, person.id, 'retest_wanted', id);
}
