import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '../shell/organization';
import { membersQuery } from './queries';

/** Everyone who can be given work. Undefined until they have arrived. */
export function usePeople() {
  const { slug } = useOrganization();
  const members = useQuery(membersQuery(slug));
  return {
    people: members.data?.members.filter(({ status }) => status !== 'suspended'),
    failure: members.error,
    retry: () => void members.refetch(),
  };
}
