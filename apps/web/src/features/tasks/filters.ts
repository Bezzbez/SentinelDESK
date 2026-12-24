import { Id, longText, Priority, Slug, TaskStatus } from '@sentineldesk/contracts';
import { z } from 'zod';

/** What the address says. Anything missing or made up falls back to my unfinished tasks. */
const Filters = z.object({
  search: longText(120).catch(''),
  owner: z.union([z.enum(['me', 'everyone']), Id]).catch('me'),
  status: z.union([z.enum(['unfinished', 'any']), TaskStatus]).catch('unfinished'),
  priority: z.union([z.literal('any'), Priority]).catch('any'),
  late: z.enum(['true', 'false']).catch('false'),
  /** Empty for all of them, because every word could be the address of a project. */
  project: z.union([z.literal(''), Slug]).catch(''),
});
export type Filters = z.infer<typeof Filters>;

export const startFilters: Filters = Filters.parse({});

export const readFilters = (params: URLSearchParams): Filters =>
  Filters.parse(Object.fromEntries(params));

/** The part of the address after the path. Only what differs from the start is in it. */
export function toAddress(filters: Filters): string {
  const changed = Object.entries(filters).filter(
    ([name, value]) => value !== startFilters[name as keyof Filters],
  );
  return changed.length ? `?${new URLSearchParams(changed)}` : '';
}

export const toQuery = ({ search, owner, status, priority, late, project }: Filters) => ({
  search: search || undefined,
  owner: owner === 'everyone' ? undefined : owner,
  status: status === 'any' || status === 'unfinished' ? undefined : status,
  unfinished: status === 'unfinished' ? 'true' : undefined,
  priority: priority === 'any' ? undefined : priority,
  late: late === 'true' ? 'true' : undefined,
  project: project || undefined,
});
