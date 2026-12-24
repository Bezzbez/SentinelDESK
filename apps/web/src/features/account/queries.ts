import { me } from '@sentineldesk/contracts';
import { queryOptions } from '@tanstack/react-query';
import { call } from '@/lib/api';

export const sessionsQuery = queryOptions({
  queryKey: ['sessions'],
  queryFn: () => call(me.sessions),
});
