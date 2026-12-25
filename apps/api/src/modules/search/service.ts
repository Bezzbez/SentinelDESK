import type { Found } from '@sentineldesk/contracts';
import type { Prisma } from '@sentineldesk/database';
import { can } from '../../core/permissions';
import { contains, wordsOf } from '../../core/search';
import type { WithSession } from '../../core/route';
import { numberIn } from '../findings/repository';
import { assessmentsVisibleTo, findingsVisibleTo } from '../links/access';
import { membersVisible } from '../organizations/repository';
import { type Context, currentCaller, visibleTo } from '../projects/access';

const mostOfAKind = 5;
/** One row more than is shown. It only says that there are others. */
const take = mostOfAKind + 1;
const group = <T>(rows: T[]) => ({
  items: rows.slice(0, mostOfAKind),
  more: rows.length > mostOfAKind,
});

/**
 * Looks through everything the caller can open, with the same filters as the lists. What they
 * cannot see gets the same answer as what does not exist. The text is never logged.
 */
export async function findEverything(
  c: Context & Pick<WithSession<unknown>, 'limits' | 'session'>,
  text: string,
): Promise<Found> {
  await c.limits.use('search', c.session.user.id);
  const caller = await currentCaller(c);
  const { tenant } = c;
  const organizationId = c.organization.id;
  const words = wordsOf(text).map(contains);
  const named = { organizationId, AND: words.map((name) => ({ name })) };
  const titled = { AND: words.map((title) => ({ title })) };

  const finding = {
    number: true,
    title: true,
    severity: true,
    status: true,
    confirmingRetestId: true,
  } as const satisfies Prisma.FindingSelect;
  const visible = { organizationId, ...findingsVisibleTo(caller) };
  // Asked for without a number too, so that every search is the same work. No finding is 0.
  const number = numberIn(text) ?? 0;
  const numbered = await tenant.finding.findMany({
    where: { ...visible, number },
    select: finding,
  });
  const others = await tenant.finding.findMany({
    where: { AND: [visible, titled, { number: { not: number } }] },
    select: finding,
    // Closed is the last status.
    orderBy: [{ status: 'asc' }, { severity: 'asc' }, { dueOn: 'asc' }, { number: 'asc' }],
    take,
  });
  const tasks = await tenant.task.findMany({
    where: { organizationId, project: visibleTo(caller), ...titled },
    select: {
      id: true,
      title: true,
      status: true,
      project: { select: { slug: true, name: true, status: true } },
    },
    orderBy: [{ status: 'asc' }, { endsOn: 'asc' }, { id: 'asc' }],
    take,
  });
  const projects = await tenant.project.findMany({
    where: { AND: [named, visibleTo(caller)] },
    select: { slug: true, name: true, status: true },
    orderBy: [{ status: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    take,
  });
  const assessments = await tenant.assessment.findMany({
    where: { AND: [named, assessmentsVisibleTo(caller)] },
    select: { id: true, name: true, status: true },
    orderBy: [{ startsOn: 'desc' }, { id: 'desc' }],
    take,
  });
  const systems = can(caller.role, 'system.manage')
    ? await tenant.system.findMany({
        where: named,
        select: { id: true, name: true, kind: true, environment: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take,
      })
    : [];
  const details = can(caller.role, 'member.details');
  const people = await tenant.membership.findMany({
    where: {
      organizationId,
      ...membersVisible(details),
      AND: words.map((name) => ({ user: { name } })),
    },
    select: { id: true, role: true, status: true, user: { select: { name: true } } },
    orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
    take,
  });

  return {
    findings: group(
      [...numbered, ...others].map(({ confirmingRetestId, ...row }) => ({
        ...row,
        awaitsConfirmation: confirmingRetestId !== null,
      })),
    ),
    tasks: group(tasks),
    projects: group(projects),
    assessments: group(assessments),
    systems: group(systems),
    people: group(
      people.map(({ user, status, ...person }) => ({
        ...person,
        name: user.name,
        ...(details && { status }),
      })),
    ),
  };
}
