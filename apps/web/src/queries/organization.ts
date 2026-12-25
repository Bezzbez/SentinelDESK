import { organizations } from '@sentineldesk/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { todayIn } from '@/lib/days';
import { useOrganization } from '@/lib/organization';

export const organizationQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'settings'],
    queryFn: () => call(organizations.get, { params: { org } }),
  });

/** Today where the organization is, for places that have to say when it cannot be loaded. */
export function useTodayQuery() {
  const { slug } = useOrganization();
  const { data, error, refetch } = useQuery(organizationQuery(slug));
  return { today: data && todayIn(data.timeZone), error, refetch };
}
/** Today where the organization is, or undefined until its time zone is known. */
export const useToday = () => useTodayQuery().today;
