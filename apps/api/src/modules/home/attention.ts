import type { Attention, Finding, Home, Severity } from '@sentineldesk/contracts';
import type { Prisma } from '@sentineldesk/database';
import { fromDay } from '../../core/dates';
import { can } from '../../core/permissions';
import * as findings from '../findings/repository';
import type { FindingFilters } from '../findings/repository';
import { type FindingRow, withLinks } from '../links/access';
import { presentFindings } from '../links/present';
import { type Caller, type Context, visibleTo } from '../projects/access';
import { countTasks, listTasks } from '../tasks/repository';
import { presentTasks } from '../tasks/service';

const most = 10;
const mostConflicts = 5;

/**
 * "Needs attention today": docs/product-spec.md. The groups never overlap, so every thing appears
 * once and the total is the sum. A late task that a critical finding waits for is told by that
 * finding, and a retest that a late task waits for by that task.
 */
export async function findAttention(
  c: Context,
  caller: Caller,
  now: string,
): Promise<Home['attention']> {
  const organizationId = c.organization.id;
  const manages = can(caller.role, 'project.manage');
  const visible = visibleTo(caller);

  // Members see their own late tasks, the others all of them (D34).
  const lateTask = {
    status: { not: 'done' },
    endsOn: { lt: fromDay(now) },
    project: { status: 'active' },
    ...(!manages && { ownerId: caller.id }),
  } satisfies Prisma.TaskWhereInput;
  const seenLateTask = { AND: [lateTask, { project: visible }] };
  const openCritical = { severity: 'critical', status: { not: 'closed' } } as const;
  const lateFilters = {
    late: true,
    ownerId: manages ? undefined : caller.id,
    and: { findings: { none: openCritical } },
  };

  const groups: { why: Exclude<Attention['why'], 'late'>; filters: FindingFilters }[] = [
    { why: 'critical', filters: { open: true, severity: 'critical' } },
    { why: 'unplanned', filters: { unplanned: true, severity: 'high' } },
    {
      why: 'retest',
      filters: {
        status: 'retest',
        and: {
          NOT: [
            { severity: 'critical' },
            { severity: 'high', taskId: null },
            { task: seenLateTask },
          ],
        },
      },
    },
    {
      why: 'review',
      filters: {
        status: 'closed',
        and: { closingClosure: { kind: 'accepted_risk', reviewOn: { lte: fromDay(now) } } },
      },
    },
  ];

  let total = await countTasks(c.tenant, organizationId, visible, lateFilters, now);
  const found = new Map<string, FindingRow[]>();
  for (const { why, filters } of groups) {
    total += await findings.countFindings(c.tenant, organizationId, caller, filters);
    found.set(why, await findings.listFindings(c.tenant, organizationId, caller, filters, most));
  }
  const tasks = await listTasks(c.tenant, organizationId, visible, lateFilters, now, null, most);
  const worst = await c.tenant.finding.findMany({
    where: {
      organizationId,
      taskId: { in: tasks.map(({ id }) => id) },
      status: { not: 'closed' },
    },
    include: withLinks,
    orderBy: [{ taskId: 'asc' }, { severity: 'asc' }, { dueOn: 'asc' }, { number: 'asc' }],
    distinct: ['taskId'],
  });

  const shown = new Map<number, Finding>();
  for (const one of await presentFindings(c, caller, [...found.values(), worst].flat(), now))
    shown.set(one.number, one);
  const items = (why: Exclude<Attention['why'], 'late'>): Attention[] =>
    found.get(why)!.map(({ number }) => ({ why, finding: shown.get(number)! }));
  const late = (await presentTasks(c, tasks, now)).map((task): Attention => {
    const finding = worst.find(({ taskId }) => taskId === task.id);
    return { why: 'late', task, finding: finding ? shown.get(finding.number)! : null };
  });
  return {
    total,
    items: [
      ...items('critical'),
      ...late,
      ...items('unplanned'),
      ...items('retest'),
      ...items('review'),
    ].slice(0, most),
  };
}

export async function findConflicts(
  c: Context,
  caller: Caller,
  now: string,
): Promise<Home['conflicts']> {
  const filters = { conflict: true };
  const rows = await findings.listFindings(
    c.tenant,
    c.organization.id,
    caller,
    filters,
    mostConflicts,
  );
  return {
    total: await findings.countFindings(c.tenant, c.organization.id, caller, filters),
    findings: await presentFindings(c, caller, rows, now),
  };
}

export const countOpen = (c: Context, caller: Caller): Promise<Record<Severity, number>> =>
  findings.countBySeverity(c.tenant, c.organization.id, caller, { open: true });
