import {
  useQueryClient,
  type FetchInfiniteQueryOptions,
  type FetchQueryOptions,
  type QueryClient,
} from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import * as findingFilters from '../findings/filters';
import {
  assessmentQuery,
  assessmentsQuery,
  findingQuery,
  findingsQuery,
  numbersQuery,
  systemsQuery,
  trendQuery,
} from '../findings/queries';
import { homeQuery } from '../home/queries';
import { onMap } from '../map/layout';
import { membersQuery } from '../people/queries';
import { projectQuery, projectsQuery } from '../projects/queries';
import * as taskFilters from '../tasks/filters';
import { taskQuery, tasksQuery } from '../tasks/queries';
import { teamsQuery } from '../teams/queries';
import { organizationQuery } from './queries';

type Ask = (client: QueryClient) => unknown;
/* eslint-disable @typescript-eslint/no-explicit-any -- each query has its own types */
const one =
  (query: FetchQueryOptions<any, any, any, any>): Ask =>
  (client) =>
    client.prefetchQuery(query);
const list =
  (query: FetchInfiniteQueryOptions<any, any, any, any, any>): Ask =>
  (client) =>
    client.prefetchInfiniteQuery(query);
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Rarely opened with a filter, so only the plain list is worth asking for early. */
const unfiltered = (search: URLSearchParams, ask: Ask) => (search.size ? [] : [ask]);

/** What the main part of each page asks for, by the part of its address after the organization. */
function asksOf(path: string, search: URLSearchParams): Ask[] {
  const [, o, org, page, id, more] = path.split('/').map(safelyDecoded);
  if (o !== 'o' || !org) return [];
  const settings = one(organizationQuery(org));
  switch (page) {
    case undefined:
      return [one(homeQuery(org)), one(trendQuery(org)), settings];
    case 'projects':
      return id
        ? [one(projectQuery(org, id)), list(tasksQuery(org, { project: id, limit: 100 })), settings]
        : [list(projectsQuery(org, 'active'))];
    case 'tasks':
      return id
        ? [one(taskQuery(org, id))]
        : [list(tasksQuery(org, taskFilters.toQuery(taskFilters.readFilters(search))))];
    case 'findings':
      if (id === 'systems') return [one(systemsQuery(org))];
      if (id === 'assessments')
        return more
          ? [one(assessmentQuery(org, more))]
          : [...unfiltered(search, list(assessmentsQuery(org, {})))];
      if (id === 'map') return [list(findingsQuery(org, onMap))];
      if (id) return Number(id) ? [one(findingQuery(org, Number(id)))] : [];
      return [
        list(findingsQuery(org, findingFilters.toQuery(findingFilters.readFilters(search)))),
        one(numbersQuery(org)),
      ];
    case 'people':
      return id ? [one(teamsQuery(org))] : [...unfiltered(search, list(membersQuery(org, {})))];
    case 'audit':
    case 'settings':
      return [settings];
    default:
      return [];
  }
}

function safelyDecoded(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return '';
  }
}

/**
 * Asks for a page's data while the page is being drawn. Its own requests start only after it has
 * glided into place, and on the first visit only once it is known who is signed in.
 */
export function usePagePrepared() {
  const client = useQueryClient();
  const path = usePathname();
  const search = useSearchParams();
  const [prepared, setPrepared] = useState<string>();
  if (typeof window === 'undefined' || prepared === path) return;
  setPrepared(path);
  for (const ask of asksOf(path, search)) void ask(client);
}
