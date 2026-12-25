import { useInfiniteQuery } from '@tanstack/react-query';
import { useAllPages } from '@/lib/use-all-pages';
import { useOrganization } from '../shell/organization';
import { membersQuery } from './queries';

/** Everyone in the organization, page after page. `data` grows until `hasNextPage` is false. */
export function useEveryone() {
  const { slug } = useOrganization();
  const members = useInfiniteQuery(membersQuery(slug, { limit: 100 }));
  useAllPages(members);
  return members;
}

/** Everyone who can be given work. Undefined until all of them have arrived. */
export function usePeople() {
  const { data, hasNextPage, error, refetch } = useEveryone();
  return {
    people: hasNextPage ? undefined : data?.filter(({ status }) => status !== 'suspended'),
    failure: error,
    retry: () => void refetch(),
  };
}
