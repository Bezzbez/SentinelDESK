import { notifications, type ResponseOf } from '@sentineldesk/contracts';
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { call } from '@/lib/api';
import { inPages, joinPages } from '@/lib/pages';

type Pages = InfiniteData<ResponseOf<typeof notifications.list>>;

const all = (org: string) => ['organization', org, 'notifications'];
const lists = (org: string) => [...all(org), 'list'];

export const notificationsQuery = (org: string, show: 'all' | 'unread') =>
  infiniteQueryOptions({
    queryKey: [...lists(org), show],
    queryFn: ({ pageParam }) =>
      call(notifications.list, {
        params: { org },
        query: { unread: show === 'unread' ? 'true' : undefined, cursor: pageParam },
      }),
    ...inPages,
    select: ({ pages }) =>
      joinPages(pages.map((page) => page.notifications)).filter(
        // One that was read a moment ago leaves this list before it is loaded again.
        ({ read }) => show === 'all' || !read,
      ),
  });

export const unreadQuery = (org: string) =>
  queryOptions({
    queryKey: [...all(org), 'unread'],
    queryFn: () => call(notifications.count, { params: { org } }),
    // The next minute is soon enough, and nothing on the page depends on it.
    retry: false,
  });

/**
 * How many are unread, asked for every minute while the tab is visible. This is the only thing a
 * timer may ask for: every other request counts as using the session and would keep it open.
 */
export const useUnread = (org: string | undefined) =>
  useQuery({
    ...unreadQuery(org ?? ''),
    enabled: org !== undefined,
    refetchInterval: 60_000,
  }).data?.unread;

/** Shows the change in the lists and in the number at once. */
function putRead(client: QueryClient, org: string, isRead: (id: string) => boolean, left: number) {
  client.setQueriesData<Pages>(
    { queryKey: lists(org) },
    (old) =>
      old && {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          notifications: page.notifications.map((row) =>
            isRead(row.id) ? { ...row, read: true } : row,
          ),
        })),
      },
  );
  client.setQueryData(
    unreadQuery(org).queryKey,
    (old) =>
      old && {
        unread: Math.max(0, left),
        newest: old.newest && !isRead(old.newest.id) ? old.newest : null,
      },
  );
}

/** For opening one. The person is leaving for its task, so a problem only leaves it unread. */
export function useRead(org: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(notifications.read, { params: { org, id } }),
    onMutate: async (id) => {
      // An answer that is already on its way does not know about this one.
      await client.cancelQueries({ queryKey: all(org) });
      const unread = client.getQueryData(unreadQuery(org).queryKey)?.unread ?? 0;
      putRead(client, org, (other) => other === id, unread - 1);
    },
    onSettled: () => client.invalidateQueries({ queryKey: all(org) }),
  });
}

export function useReadAll(org: string, onRead: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (upTo: string) => call(notifications.readAll, { params: { org }, body: { upTo } }),
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: all(org) });
      putRead(client, org, () => true, 0);
      onRead();
    },
    onSettled: () => client.invalidateQueries({ queryKey: all(org) }),
  });
}
