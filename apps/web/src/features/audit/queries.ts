import { audit, type QueryInput } from '@sentineldesk/contracts';
import { infiniteQueryOptions } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { inPages, joinPages } from '@/lib/pages';

export const auditQuery = (org: string, query: QueryInput<typeof audit.list>) =>
  infiniteQueryOptions({
    queryKey: ['organization', org, 'audit', query],
    queryFn: ({ pageParam }) =>
      call(audit.list, { params: { org }, query: { ...query, cursor: pageParam } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.events)),
  });
