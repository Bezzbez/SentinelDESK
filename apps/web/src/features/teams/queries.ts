import { teams } from '@sentineldesk/contracts';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { refreshWork } from '../projects/queries';

export const teamsQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'teams'],
    queryFn: () => call(teams.list, { params: { org } }),
  });

/** A team gives access to projects, so those change with it. */
export const refreshTeams = (client: QueryClient, org: string) => {
  void client.invalidateQueries(teamsQuery(org));
  void refreshWork(client, org);
};
