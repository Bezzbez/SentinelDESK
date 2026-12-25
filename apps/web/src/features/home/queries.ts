import { home } from '@sentineldesk/contracts';
import { queryOptions } from '@tanstack/react-query';
import { call } from '@/lib/api';

export const homeQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'home'],
    queryFn: () => call(home.get, { params: { org } }),
  });
