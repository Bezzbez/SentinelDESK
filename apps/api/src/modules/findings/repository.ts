import { randomInt } from 'node:crypto';
import { type FindingSort, type FindingStatus, Severity } from '@sentineldesk/contracts';
import type { Prisma, TenantDb } from '@sentineldesk/database';
import {
  byDate,
  byNumber,
  byRank,
  byText,
  type Column,
  type Direction,
  directionOf,
  orderOf,
  reversed,
} from '../../core/order';
import { type Caller, visibleTo } from '../projects/access';
import { findingsVisibleTo, isOpen, withLinks } from '../links/access';
import { inConflict } from '../links/numbers';
import { person } from '../teams/people';

export interface FindingFilters {
  ownerId?: string | undefined;
  severity?: Severity | undefined;
  status?: FindingStatus | undefined;
  open?: boolean | undefined;
  assessment?: string | undefined;
  system?: string | undefined;
  project?: string | undefined;
  task?: string | undefined;
  unplanned?: boolean | undefined;
  conflict?: boolean | undefined;
  search?: string | undefined;
  /** More conditions, for the home page. */
  and?: Prisma.FindingWhereInput | undefined;
}

/** The number in "SD-4821", "sd 4821" or "4821", when the text is nothing else. */
export const numberIn = (text = ''): number | undefined => {
  const digits = /^\s*(?:sd[-\s]?)?(\d{1,9})\s*$/i.exec(text)?.[1];
  return digits === undefined ? undefined : Number(digits);
};

/** Every number and list of findings goes through here, so that they always agree. */
export const matching = (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  filters: FindingFilters,
): Prisma.FindingWhereInput => {
  // Filters about the task or its project say nothing about those the caller cannot see.
  const seenTask = { task: { project: visibleTo(caller) } };
  const number = numberIn(filters.search);
  return {
    organizationId,
    ownerId: filters.ownerId,
    severity: filters.severity,
    status: filters.status,
    systemId: filters.system,
    AND: [
      findingsVisibleTo(caller),
      filters.open ? isOpen : {},
      filters.unplanned ? { ...isOpen, taskId: null } : {},
      filters.conflict ? { AND: [seenTask, inConflict(db)] } : {},
      filters.project ? { AND: [seenTask, { task: { project: { slug: filters.project } } }] } : {},
      filters.task ? { AND: [seenTask, { taskId: filters.task }] } : {},
      filters.assessment
        ? {
            assessmentId: filters.assessment,
            ...(caller.role !== 'admin' && {
              assessment: { participants: { some: { membershipId: caller.id } } },
            }),
          }
        : {},
      filters.search
        ? {
            OR: [
              ...(number === undefined ? [] : [{ number }]),
              // Prisma leaves the wildcards of LIKE as they are.
              {
                title: {
                  contains: filters.search.replace(/[\\%_]/g, '\\$&'),
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {},
      filters.and ?? {},
    ],
  };
};

type InOrder = Pick<Prisma.FindingGetPayload<object>, 'number' | 'title' | 'severity' | 'dueOn'> & {
  owner: { user: { name: string } };
};
type FindingColumn = Column<
  InOrder,
  Prisma.FindingWhereInput,
  Prisma.FindingOrderByWithRelationInput
>;
const columns: Record<'severity' | 'dueOn' | 'owner' | 'title' | 'number', FindingColumn> = {
  // The database starts with the most serious one. Upwards here means from Low to Critical.
  severity: byRank(
    Severity.options.toReversed(),
    (finding) => finding.severity,
    (is) => ({ severity: is }),
    (direction) => ({ severity: reversed(direction) }),
  ),
  dueOn: byDate(
    (finding) => finding.dueOn,
    (is) => ({ dueOn: is }),
    (dueOn) => ({ dueOn }),
  ),
  // The name that is shown next to the finding, so its place says nothing that the row does not.
  owner: byText(
    ({ owner }) => owner.user.name,
    (is) => ({ owner: { user: { name: is } } }),
    (name) => ({ owner: { user: { name } } }),
  ),
  title: byText(
    (finding) => finding.title,
    (is) => ({ title: is }),
    (title) => ({ title }),
  ),
  number: byNumber(
    (finding) => finding.number,
    (is) => ({ number: is }),
    (number) => ({ number }),
  ),
};

/** Of equal ones, the most serious come first, then the first to be due. */
export function findingOrder(sort: FindingSort) {
  const [key, direction] = directionOf(sort);
  const others = [
    { name: 'severity', way: 'desc' },
    { name: 'dueOn', way: 'asc' },
    { name: 'number', way: 'asc' },
  ] as const;
  return orderOf<InOrder, Prisma.FindingWhereInput, Prisma.FindingOrderByWithRelationInput>([
    [columns[key], direction],
    ...others
      .filter(({ name }) => name !== key)
      .map(({ name, way }): [FindingColumn, Direction] => [columns[name], way]),
  ]);
}

export const listFindings = (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  filters: FindingFilters,
  take: number,
  order = findingOrder('-severity'),
  place: string[] | null = null,
) =>
  db.finding.findMany({
    where: { AND: [matching(db, organizationId, caller, filters), order.after(place)] },
    include: withLinks,
    orderBy: order.orderBy,
    take,
  });

/** The same list without what belongs to each finding, which takes seven more questions. */
export const listFindingIds = async (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  filters: FindingFilters,
  take: number,
): Promise<string[]> => {
  const rows = await db.finding.findMany({
    where: matching(db, organizationId, caller, filters),
    select: { id: true },
    orderBy: findingOrder('-severity').orderBy,
    take,
  });
  return rows.map(({ id }) => id);
};

export const countFindings = (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  filters: FindingFilters,
) => db.finding.count({ where: matching(db, organizationId, caller, filters) });

export const countBySeverity = async (
  db: TenantDb,
  organizationId: string,
  caller: Caller,
  filters: FindingFilters,
): Promise<Record<Severity, number>> => {
  const rows = await db.finding.groupBy({
    by: ['severity'],
    where: matching(db, organizationId, caller, filters),
    _count: { _all: true },
  });
  const of = (severity: Severity) =>
    rows.find((row) => row.severity === severity)?._count._all ?? 0;
  return { critical: of('critical'), high: of('high'), medium: of('medium'), low: of('low') };
};

export const withEverything = {
  ...withLinks,
  retests: {
    include: { tester: person, confirmation: { include: { confirmer: person } } },
    orderBy: [{ at: 'desc' }, { id: 'desc' }],
  },
  closures: {
    include: { approver: person, duplicateOf: { select: { number: true } } },
    orderBy: [{ at: 'desc' }, { id: 'desc' }],
  },
  evidence: { include: { addedBy: person }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} as const satisfies Prisma.FindingInclude;
export type FullRow = Prisma.FindingGetPayload<{ include: typeof withEverything }>;

export const findFull = (db: TenantDb, organizationId: string, id: string): Promise<FullRow> =>
  db.finding.findUniqueOrThrow({
    where: { organizationId_id: { organizationId, id } },
    include: withEverything,
  });

/** Numbers of this length are drawn first. Short enough to say aloud. */
const fewestDigits = 4;
/** Still fits in the column, and in what the search takes for a number. */
const mostDigits = 9;

/**
 * A random number that no finding of this organization has, so that nobody can tell from numbers
 * how many findings they cannot see. Two at once wait for each other at the counter, so they never
 * get the same one, and a request that fails is not counted.
 */
export async function newNumber(db: TenantDb, organizationId: string): Promise<number> {
  const { findingCount } = await db.organization.update({
    where: { id: organizationId },
    data: { findingCount: { increment: 1 } },
    select: { findingCount: true },
  });
  // About one in ten numbers of a length is used before they get longer. So one of twenty is as
  // good as always free, and if none is, a digit more surely has one.
  const enough = String(findingCount * 10).length;
  for (let digits = Math.max(fewestDigits, enough); digits <= mostDigits; digits++) {
    const drawn = Array.from({ length: 20 }, () => randomInt(10 ** (digits - 1), 10 ** digits));
    const taken = await db.finding.findMany({
      where: { organizationId, number: { in: drawn } },
      select: { number: true },
    });
    const free = drawn.find((number) => !taken.some((one) => one.number === number));
    if (free !== undefined) return free;
  }
  throw new Error('No free number for a finding');
}

export const updateFinding = (
  db: TenantDb,
  organizationId: string,
  id: string,
  data: Prisma.FindingUncheckedUpdateInput,
) =>
  db.finding.update({
    where: { organizationId_id: { organizationId, id } },
    data: { ...data, version: { increment: 1 } },
  });
