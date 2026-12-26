import { projects, type ProjectDetails, type ProjectStatus } from '@sentineldesk/contracts';
import { infiniteQueryOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { call } from '@/lib/api';
import { inPages, joinPages } from '@/lib/pages';

/** The lists of the projects page. The API works out which ones are blocked or at risk. */
export type ProjectList = ProjectStatus | 'at-risk' | 'blocked';

export const projectsQuery = (org: string, list: ProjectList, search = '') =>
  infiniteQueryOptions({
    queryKey: ['organization', org, 'projects', 'list', list, search],
    queryFn: ({ pageParam }) =>
      call(projects.list, {
        params: { org },
        query: {
          ...(list === 'at-risk'
            ? { health: 'at_risk' }
            : list === 'blocked'
              ? { health: 'blocked' }
              : { status: list }),
          search: search || undefined,
          cursor: pageParam,
        },
      }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.projects)),
  });

export const projectQuery = (org: string, project: string) =>
  queryOptions({
    queryKey: ['organization', org, 'projects', 'one', project],
    queryFn: () => call(projects.get, { params: { org, project } }),
  });

export function putProject(client: QueryClient, org: string, changed: ProjectDetails) {
  client.setQueryData(projectQuery(org, changed.slug).queryKey, changed);
  void refreshWork(client, org);
}

/** They count in each other, and a project's access decides about its tasks and findings. */
const work = (org: string) => [
  ['organization', org, 'projects'],
  ['organization', org, 'tasks'],
  ['organization', org, 'findings'],
  ['organization', org, 'assessments'],
];

export const refreshWork = (client: QueryClient, org: string) =>
  Promise.all(work(org).map((queryKey) => client.invalidateQueries({ queryKey })));

/** For leaving a page the person can no longer see: loading it again would only show a 404. */
export const forgetWork = (client: QueryClient, org: string) =>
  work(org).forEach((queryKey) => void client.invalidateQueries({ queryKey, refetchType: 'none' }));
