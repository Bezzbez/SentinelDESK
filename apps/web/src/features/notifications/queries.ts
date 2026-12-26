import { notifications, type Notification, type ResponseOf } from '@sentineldesk/contracts';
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

export type Show = 'all' | 'unread' | 'archived';

export const notificationsQuery = (org: string, show: Show) =>
  infiniteQueryOptions({
    queryKey: [...lists(org), show],
    queryFn: ({ pageParam }) =>
      call(notifications.list, {
        params: { org },
        query: {
          unread: show === 'unread' ? 'true' : undefined,
          archived: show === 'archived' ? 'true' : undefined,
          cursor: pageParam,
        },
      }),
    ...inPages,
    select: ({ pages }) =>
      joinPages(pages.map((page) => page.notifications)).filter(
        // One that was changed a moment ago leaves its list before it is loaded again.
        ({ read, archived }) => archived === (show === 'archived') && (show !== 'unread' || !read),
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

type State = Pick<Notification, 'read' | 'archived'>;

/** Shows the change in the lists and in the number at once. */
function put(client: QueryClient, org: string, isMeant: (id: string) => boolean, to: State) {
  client.setQueriesData<Pages>(
    { queryKey: lists(org) },
    (old) =>
      old && {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          notifications: page.notifications.map((row) =>
            isMeant(row.id) ? { ...row, ...to } : row,
          ),
        })),
      },
  );
}
const putNumber = (client: QueryClient, org: string, by: number, isRead: (id: string) => boolean) =>
  client.setQueryData(
    unreadQuery(org).queryKey,
    (old) =>
      old && {
        unread: Math.max(0, old.unread + by),
        newest: old.newest && !isRead(old.newest.id) ? old.newest : null,
      },
  );

/** What can be done with one of them, and how it is afterwards. */
const after = {
  read: { read: true, archived: false },
  unread: { read: false, archived: false },
  archive: { read: true, archived: true },
  restore: { read: true, archived: false },
} satisfies Record<string, State>;
export type Change = keyof typeof after;

/** Shown at once. When it is refused, the lists are loaded again and show what is saved. */
export function useChange(org: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ row, to }: { row: Notification; to: Change }) =>
      call(notifications[to], { params: { org, id: row.id } }),
    onMutate: async ({ row, to }) => {
      // An answer that is already on its way does not know about this one.
      await client.cancelQueries({ queryKey: all(org) });
      const { read } = after[to];
      put(client, org, (id) => id === row.id, after[to]);
      putNumber(client, org, Number(row.read) - Number(read), (id) => read && id === row.id);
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
      // Those that were put away are read already.
      client.setQueriesData<Pages>(
        { queryKey: lists(org) },
        (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              notifications: page.notifications.map((row) => ({ ...row, read: true })),
            })),
          },
      );
      putNumber(client, org, -Infinity, () => true);
      onRead();
    },
    onSettled: () => client.invalidateQueries({ queryKey: all(org) }),
  });
}
