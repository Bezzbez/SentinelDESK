import { teams } from '@sentineldesk/contracts';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { refreshWork } from '@/queries/work';

export const teamsQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'teams'],
    queryFn: () => call(teams.list, { params: { org } }),
  });

/** Takes a deleted team off the page at once, so that nothing can be done with it any more. */
export const dropTeam = (client: QueryClient, org: string, id: string) =>
  client.setQueryData(
    teamsQuery(org).queryKey,
    (old) => old && { ...old, teams: old.teams.filter((team) => team.id !== id) },
  );

/** A team gives access to projects, so those change with it. */
export const refreshTeams = (client: QueryClient, org: string) => {
  void client.invalidateQueries(teamsQuery(org));
  void refreshWork(client, org);
};
