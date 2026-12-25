import { FindingSort, FindingStatus, Id, longText, Severity, Slug } from '@sentineldesk/contracts';
import { z } from 'zod';
import { addressOf } from '@/lib/address';
import type { FindingQuery } from '@/queries/findings';

/** What the address says. Anything missing or made up falls back to everything not closed. */
const Filters = z.object({
  search: longText(120).catch(''),
  severity: z.union([z.literal('any'), Severity]).catch('any'),
  owner: z.union([z.enum(['me', 'everyone']), Id]).catch('everyone'),
  status: z.union([z.enum(['unfinished', 'any']), FindingStatus]).catch('unfinished'),
  /** Whether a task fixes it in time. */
  plan: z.enum(['any', 'none', 'conflict']).catch('any'),
  /** Empty for all of them, because every word could be the address of a project. */
  project: z.union([z.literal(''), Slug]).catch(''),
  sort: FindingSort.catch('-severity'),
});
export type Filters = z.infer<typeof Filters>;

export const startFilters: Filters = Filters.parse({});

export const readFilters = (params: URLSearchParams): Filters =>
  Filters.parse(Object.fromEntries(params));

export const toAddress = (filters: Filters) => addressOf(filters, startFilters);

export const sortWords: Record<FindingSort, string> = {
  '-severity': 'Most severe',
  severity: 'Least severe',
  dueOn: 'Due first',
  '-dueOn': 'Due last',
  owner: 'Owner, A to Z',
  '-owner': 'Owner, Z to A',
  title: 'Title, A to Z',
  '-title': 'Title, Z to A',
};

export const toQuery = (filters: Filters): FindingQuery => {
  const { search, severity, owner, status, plan, project, sort } = filters;
  return {
    search: search || undefined,
    severity: severity === 'any' ? undefined : severity,
    owner: owner === 'everyone' ? undefined : owner,
    status: status === 'any' || status === 'unfinished' ? undefined : status,
    open: status === 'unfinished' ? 'true' : undefined,
    unplanned: plan === 'none' ? 'true' : undefined,
    conflict: plan === 'conflict' ? 'true' : undefined,
    project: project || undefined,
    sort: sort === startFilters.sort ? undefined : sort,
  };
};
