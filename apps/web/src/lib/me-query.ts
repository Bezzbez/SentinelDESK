import { me } from '@sentineldesk/contracts';
import { queryOptions } from '@tanstack/react-query';
import { call } from './api';

/** Apart from session.ts, because the web server asks this too and has no hooks. */
export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () => call(me.get),
  // Several parts of a page ask who is signed in, some of them a moment later.
  staleTime: 10_000,
});
