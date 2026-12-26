import type { Attention, Home, Severity } from '@sentineldesk/contracts';
import type { Prisma } from '@sentineldesk/database';
import { fromDay } from '../../core/dates';
import { can } from '../../core/permissions';
import * as findings from '../findings/repository';
import type { FindingFilters } from '../findings/repository';
import { presentFindings } from '../links/present';
import { type Caller, type Context, visibleTo } from '../projects/access';
import { countTasks, listTasks, type TaskRow } from '../tasks/repository';
import { presentTasks } from '../tasks/service';

const most = 10;
const mostConflicts = 5;

/** A list that is not full holds everything, so only a full one needs a question for its number. */
const totalOf = async (list: unknown[], limit: number, count: () => Promise<number>) =>
  list.length < limit ? list.length : count();

/**
 * What needs attention, the date conflicts, and `next`: these tasks of the caller. The lists are
 * found first, as ids. Then every finding and task is read once, for all of them together.
 *
 * "Needs attention today": docs/product-spec.md. The groups never overlap, so every thing appears
 * once and the total is the sum. A late task that a critical finding waits for is told by that
 * finding, and a retest that a late task waits for by that task.
 */
export async function findWork(
  c: Context,
  caller: Caller,
  next: TaskRow[],
  now: string,
): Promise<Pick<Home, 'attention' | 'conflicts' | 'next'>> {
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

  const list = async (filters: FindingFilters, limit: number) => {
    const ids = await findings.listFindingIds(c.tenant, organizationId, caller, filters, limit);
    const total = await totalOf(ids, limit, () =>
      findings.countFindings(c.tenant, organizationId, caller, filters),
    );
    return { ids, total };
  };
  const found = new Map<Attention['why'], Awaited<ReturnType<typeof list>>>();
  for (const { why, filters } of groups) found.set(why, await list(filters, most));
  const inConflict = await list({ conflict: true }, mostConflicts);

  const tasks = await listTasks(c.tenant, organizationId, visible, lateFilters, now, most);
  const late = await totalOf(tasks, most, () =>
    countTasks(c.tenant, organizationId, visible, lateFilters, now),
  );
  const worst = tasks.length
    ? await c.tenant.finding.findMany({
        where: {
          organizationId,
          taskId: { in: tasks.map(({ id }) => id) },
          status: { not: 'closed' },
        },
        select: { id: true, taskId: true },
        orderBy: [{ taskId: 'asc' }, { severity: 'asc' }, { dueOn: 'asc' }, { number: 'asc' }],
        distinct: ['taskId'],
      })
    : [];

  const ids = [...found.values(), inConflict].flatMap((of) => of.ids);
  ids.push(...worst.map(({ id }) => id));
  const rows = ids.length
    ? await findings.listFindings(
        c.tenant,
        organizationId,
        caller,
        { and: { id: { in: ids } } },
        ids.length,
      )
    : [];
  const presented = await presentFindings(c, caller, rows, now);
  const shown = new Map(rows.map(({ id }, index) => [id, presented[index]!]));
  const show = (these: string[]) => these.flatMap((id) => shown.get(id) ?? []);
  const shownTasks = await presentTasks(c, [...tasks, ...next], now);

  const items = (why: Exclude<Attention['why'], 'late'>): Attention[] =>
    show(found.get(why)!.ids).map((finding) => ({ why, finding }));
  const lateItems = shownTasks.slice(0, tasks.length).map((task): Attention => {
    const id = worst.find(({ taskId }) => taskId === task.id)?.id;
    return { why: 'late', task, finding: (id && shown.get(id)) || null };
  });
  return {
    attention: {
      total: [...found.values()].reduce((sum, { total }) => sum + total, late),
      items: [
        ...items('critical'),
        ...lateItems,
        ...items('unplanned'),
        ...items('retest'),
        ...items('review'),
      ].slice(0, most),
    },
    conflicts: { total: inConflict.total, findings: show(inConflict.ids) },
    next: shownTasks.slice(tasks.length),
  };
}

export const countOpen = (c: Context, caller: Caller): Promise<Record<Severity, number>> =>
  findings.countBySeverity(c.tenant, c.organization.id, caller, { open: true });
