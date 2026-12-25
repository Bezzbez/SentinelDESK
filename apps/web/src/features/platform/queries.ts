import { platform, type PlatformOrganization, type ResponseOf } from '@sentineldesk/contracts';
import { infiniteQueryOptions, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { inPages, joinPages } from '@/lib/pages';

type Pages = InfiniteData<ResponseOf<typeof platform.organizations>>;

const lists = ['platform', 'organizations'];

export const platformQuery = (search: string) =>
  infiniteQueryOptions({
    queryKey: [...lists, search],
    queryFn: ({ pageParam }) =>
      call(platform.organizations, { query: { search: search || undefined, cursor: pageParam } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.organizations)),
  });

export const refreshOrganizations = (client: QueryClient) =>
  client.invalidateQueries({ queryKey: lists });

/** Shows a change at once, then asks again: only the API knows where a new one belongs. */
export function putOrganization(client: QueryClient, changed: PlatformOrganization) {
  client.setQueriesData<Pages>(
    { queryKey: lists },
    (old) =>
      old && {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          organizations: page.organizations.map((one) => (one.id === changed.id ? changed : one)),
        })),
      },
  );
  void refreshOrganizations(client);
}
