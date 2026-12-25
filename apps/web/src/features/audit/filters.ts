import { audit, Day, Id, RecordKind, Slug } from '@sentineldesk/contracts';
import { z } from 'zod';
import { addressOf } from '@/lib/address';

/** What the address says. Anything missing or made up falls back to everything. */
const Filters = z.object({
  actor: z.union([z.enum(['me', 'everyone']), Id]).catch('everyone'),
  kind: z.union([z.literal('any'), RecordKind]).catch('any'),
  /** Empty for all of them, because every word could be the address of a project. */
  project: z.union([z.literal(''), Slug]).catch(''),
  from: z.union([z.literal(''), Day]).catch(''),
  to: z.union([z.literal(''), Day]).catch(''),
});
export type Filters = z.infer<typeof Filters>;

export const startFilters: Filters = Filters.parse({});

export const readFilters = (params: URLSearchParams): Filters =>
  Filters.parse(Object.fromEntries(params));

export const toAddress = (filters: Filters) => addressOf(filters, startFilters);

export const toQuery = ({ actor, kind, project, from, to }: Filters) => ({
  actor: actor === 'everyone' ? undefined : actor,
  kind: kind === 'any' ? undefined : kind,
  project: project || undefined,
  from: from || undefined,
  to: to || undefined,
});

/** Why the API would refuse these: only the order of the two dates can be wrong. */
export const datesProblem = (filters: Filters): string | undefined =>
  audit.list.query.safeParse(toQuery(filters)).error?.issues[0]?.message;
