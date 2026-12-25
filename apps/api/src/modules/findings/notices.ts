import type { Prisma } from '@sentineldesk/database';
import { type Context } from '../projects/access';
import { notify } from '../notifications/notify';

type FindingNews =
  | 'finding_assigned'
  | 'retest_wanted'
  | 'retest_failed'
  | 'confirmation_wanted'
  | 'fix_sent_back'
  | 'finding_closed'
  | 'finding_reopened';

export const notifyFinding = (c: Context, recipientId: string, kind: FindingNews, id: string) =>
  notify(c, recipientId, kind, { findingId: id });

interface Asked {
  id: string;
  cycle: number;
  assessmentId: string;
}

/**
 * Asks the people who may test it: participants who did not work on the fix (R5). When there is
 * nobody like that, the admins hear about it, because otherwise it would wait for ever.
 */
export const notifyTesters = (c: Context, finding: Asked) => ask(c, finding, 'retest_wanted');

/** The same for the second person: managers who take part, had no part in it, and did not test. */
export const notifyConfirmers = (c: Context, finding: Asked) =>
  ask(c, finding, 'confirmation_wanted', {
    role: { in: ['admin', 'manager'] },
    retests: { none: { findingId: finding.id, cycle: finding.cycle } },
  });

async function ask(
  c: Context,
  { id, cycle, assessmentId }: Asked,
  kind: FindingNews,
  only: Prisma.MembershipWhereInput = {},
) {
  const free = {
    organizationId: c.organization.id,
    status: 'active',
    user: { status: 'active' },
    involvements: { none: { findingId: id, cycle } },
  } as const;
  const find = (where: Prisma.MembershipWhereInput) =>
    c.tenant.membership.findMany({
      where: { AND: [free, only, where] },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
  const participants = await find({ assessments: { some: { assessmentId } } });
  for (const person of participants.length ? participants : await find({ role: 'admin' }))
    await notifyFinding(c, person.id, kind, id);
}
