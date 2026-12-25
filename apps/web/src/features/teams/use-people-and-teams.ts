import { useQuery } from '@tanstack/react-query';
import { usePeople } from '../people/use-people';
import { useOrganization } from '../shell/organization';
import { teamsQuery } from './queries';

/** Everyone who can be given access. `lists` is undefined until both have arrived. */
export function usePeopleAndTeams() {
  const { slug } = useOrganization();
  const { people, failure, retry } = usePeople();
  const teams = useQuery(teamsQuery(slug));
  return {
    lists: people && teams.data && { people, teams: teams.data.teams },
    failure: failure ?? teams.error,
    retry: () => {
      retry();
      void teams.refetch();
    },
  };
}
