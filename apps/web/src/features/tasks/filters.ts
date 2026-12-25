import { Id, longText, Priority, Slug, TaskStatus } from '@sentineldesk/contracts';
import { z } from 'zod';
import { addressOf } from '@/lib/address';

/** What the address says. Anything missing or made up falls back to my unfinished tasks. */
const Filters = z.object({
  search: longText(120).catch(''),
  owner: z.union([z.enum(['me', 'everyone']), Id]).catch('me'),
  status: z.union([z.enum(['unfinished', 'any']), TaskStatus]).catch('unfinished'),
  priority: z.union([z.literal('any'), Priority]).catch('any'),
  late: z.enum(['true', 'false']).catch('false'),
  dueSoon: z.enum(['true', 'false']).catch('false'),
  /** Empty for all of them, because every word could be the address of a project. */
  project: z.union([z.literal(''), Slug]).catch(''),
});
export type Filters = z.infer<typeof Filters>;

export const startFilters: Filters = Filters.parse({});

export function readFilters(params: URLSearchParams): Filters {
  const filters = Filters.parse(Object.fromEntries(params));
  // No task is both, and one choice on the page stands for the two.
  return filters.late === 'true' ? { ...filters, dueSoon: 'false' } : filters;
}

export const toAddress = (filters: Filters) => addressOf(filters, startFilters);

export const toQuery = ({ search, owner, status, priority, late, dueSoon, project }: Filters) => ({
  search: search || undefined,
  owner: owner === 'everyone' ? undefined : owner,
  status: status === 'any' || status === 'unfinished' ? undefined : status,
  unfinished: status === 'unfinished' ? 'true' : undefined,
  priority: priority === 'any' ? undefined : priority,
  late: late === 'true' ? 'true' : undefined,
  dueSoon: dueSoon === 'true' ? 'true' : undefined,
  project: project || undefined,
});
