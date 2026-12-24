import {
  comments,
  tasks,
  type Comment,
  type QueryInput,
  type ResponseOf,
  type TaskDetails,
} from '@sentineldesk/contracts';
import {
  infiniteQueryOptions,
  queryOptions,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { call } from '@/lib/api';
import { inPages, joinPages } from '@/lib/pages';
import { refreshWork } from '../projects/queries';

const list = (org: string) => ['organization', org, 'tasks', 'list'];
const inTask = (org: string, id: string) => ['organization', org, 'tasks', 'one', id];

type TaskPages = InfiniteData<ResponseOf<typeof tasks.list>>;
type CommentPages = InfiniteData<ResponseOf<typeof comments.list>>;

export const tasksQuery = (org: string, query: QueryInput<typeof tasks.list>) =>
  infiniteQueryOptions({
    queryKey: [...list(org), query],
    queryFn: ({ pageParam }) =>
      call(tasks.list, { params: { org }, query: { ...query, cursor: pageParam } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.tasks)),
  });

export const taskQuery = (org: string, id: string) =>
  queryOptions({
    queryKey: [...inTask(org, id), 'details'],
    queryFn: () => call(tasks.get, { params: { org, id } }),
  });

export const historyQuery = (org: string, id: string) =>
  infiniteQueryOptions({
    queryKey: [...inTask(org, id), 'history'],
    queryFn: ({ pageParam }) =>
      call(tasks.history, { params: { org, id }, query: { cursor: pageParam, limit: 20 } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.events)),
  });

export const commentsQuery = (org: string, id: string) =>
  infiniteQueryOptions({
    queryKey: [...inTask(org, id), 'comments'],
    queryFn: ({ pageParam }) =>
      call(comments.list, { params: { org, id }, query: { cursor: pageParam, limit: 100 } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.comments)),
  });

/** Shows a change everywhere at once, then asks for the lists again: filters may no longer fit. */
export function putTask(client: QueryClient, org: string, changed: TaskDetails) {
  client.setQueryData(taskQuery(org, changed.id).queryKey, changed);
  client.setQueriesData<TaskPages>(
    { queryKey: list(org) },
    (old) =>
      old && {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          tasks: page.tasks.map((task) => (task.id === changed.id ? changed : task)),
        })),
      },
  );
  void refreshWork(client, org);
}

/** Adds a comment at the end, or replaces it. */
export function putComment(client: QueryClient, org: string, taskId: string, changed: Comment) {
  client.setQueryData<CommentPages>(
    commentsQuery(org, taskId).queryKey,
    (old) =>
      old && {
        ...old,
        pages: old.pages.map((page, index) => {
          const known = old.pages.some((p) => p.comments.some(({ id }) => id === changed.id));
          if (!known && index === old.pages.length - 1)
            return { ...page, comments: [...page.comments, changed] };
          return {
            ...page,
            comments: page.comments.map((c) => (c.id === changed.id ? changed : c)),
          };
        }),
      },
  );
  void client.invalidateQueries(historyQuery(org, taskId));
}
