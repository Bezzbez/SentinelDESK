import { organizations } from '@sentineldesk/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { todayIn } from '@/lib/days';
import { useOrganization } from './organization';

export const organizationQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'settings'],
    queryFn: () => call(organizations.get, { params: { org } }),
  });

/** Today where the organization is, or undefined until its time zone is known. */
export function useToday(): string | undefined {
  const { slug } = useOrganization();
  const { data } = useQuery(organizationQuery(slug));
  return data && todayIn(data.timeZone);
}
