import { platform, type PlatformOrganization, type ResponseOf } from '@sentineldesk/contracts';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { call } from '@/lib/api';

type Organizations = ResponseOf<typeof platform.organizations>;

export const platformQuery = queryOptions({
  queryKey: ['platform', 'organizations'],
  queryFn: () => call(platform.organizations),
});

/** Adds or replaces one organization, in the order the API uses. */
export function putOrganization(client: QueryClient, changed: PlatformOrganization) {
  client.setQueryData<Organizations>(
    platformQuery.queryKey,
    (old) =>
      old && {
        organizations: [...old.organizations.filter(({ id }) => id !== changed.id), changed].sort(
          (a, b) => a.name.localeCompare(b.name),
        ),
      },
  );
}
