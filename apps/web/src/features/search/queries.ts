import { search } from '@sentineldesk/contracts';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { call } from '@/lib/api';

/**
 * The text is part of the key, so an answer that comes late is never shown for a newer text. No
 * answer is kept: what someone may see can change.
 */
export const foundQuery = (org: string, text: string) =>
  queryOptions({
    queryKey: ['organization', org, 'search', text],
    queryFn: () => call(search.everything, { params: { org }, query: { text } }),
    enabled: text !== '',
    placeholderData: keepPreviousData,
    gcTime: 0,
    // Someone is waiting with their hands on the keys: say it at once.
    retry: false,
  });
