import { useQuery } from '@tanstack/react-query';
import { membersQuery } from '../people/queries';
import { useOrganization } from '../shell/organization';
import { teamsQuery } from './queries';

/** Everyone who can be given access. `lists` is undefined until both have arrived. */
export function usePeopleAndTeams() {
  const { slug } = useOrganization();
  const members = useQuery(membersQuery(slug));
  const teams = useQuery(teamsQuery(slug));
  return {
    lists: members.data &&
      teams.data && {
        people: members.data.members.filter(({ status }) => status !== 'suspended'),
        teams: teams.data.teams,
      },
    failure: members.error ?? teams.error,
    retry: () => {
      void members.refetch();
      void teams.refetch();
    },
  };
}
