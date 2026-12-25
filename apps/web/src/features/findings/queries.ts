import {
  assessments,
  findings,
  systems,
  type AssessmentDetails,
  type FindingDetails,
  type QueryInput,
} from '@sentineldesk/contracts';
import {
  infiniteQueryOptions,
  queryOptions,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { call } from '@/lib/api';
import { inPages, joinPages } from '@/lib/pages';
import { refreshWork } from '../projects/queries';
import { useOrganization } from '../shell/organization';

const inFindings = (org: string) => ['organization', org, 'findings'];
const inAssessments = (org: string) => ['organization', org, 'assessments'];

export type FindingQuery = QueryInput<typeof findings.list>;

export const findingsQuery = (org: string, query: FindingQuery) =>
  infiniteQueryOptions({
    queryKey: [...inFindings(org), 'list', query],
    queryFn: ({ pageParam }) =>
      call(findings.list, { params: { org }, query: { ...query, cursor: pageParam } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.findings)),
  });

export const numbersQuery = (org: string) =>
  queryOptions({
    queryKey: [...inFindings(org), 'numbers'],
    queryFn: () => call(findings.numbers, { params: { org } }),
  });

export const trendQuery = (org: string) =>
  queryOptions({
    queryKey: [...inFindings(org), 'trend'],
    queryFn: () => call(findings.trend, { params: { org } }),
  });

export const findingQuery = (org: string, number: number) =>
  queryOptions({
    queryKey: [...inFindings(org), 'one', number, 'details'],
    queryFn: () => call(findings.get, { params: { org, number } }),
  });

export const findingHistoryQuery = (org: string, number: number) =>
  infiniteQueryOptions({
    queryKey: [...inFindings(org), 'one', String(number), 'history'],
    queryFn: ({ pageParam }) =>
      call(findings.history, { params: { org, number }, query: { cursor: pageParam, limit: 20 } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.events)),
  });

export function putFinding(client: QueryClient, org: string, changed: FindingDetails) {
  client.setQueryData(findingQuery(org, changed.number).queryKey, changed);
  void refreshWork(client, org);
}

/** What every form about one finding needs to save it, and to go on after someone saved first. */
export function useFindingForm(finding: FindingDetails) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  return {
    org,
    params: { org, number: finding.number },
    version: finding.version,
    put: (changed: FindingDetails) => putFinding(client, org, changed),
    /** The page may be out of date: that is the usual reason for a refusal. */
    onFailure: () => void refreshWork(client, org),
    newest: (): Promise<{ version: number }> =>
      client.fetchQuery(findingQuery(org, finding.number)).then(({ version }) => ({ version })),
  };
}

export const assessmentsQuery = (org: string, query: QueryInput<typeof assessments.list> = {}) =>
  infiniteQueryOptions({
    queryKey: [...inAssessments(org), 'list', query],
    queryFn: ({ pageParam }) =>
      call(assessments.list, { params: { org }, query: { ...query, cursor: pageParam } }),
    ...inPages,
    select: ({ pages }) => joinPages(pages.map((page) => page.assessments)),
  });

export const assessmentQuery = (org: string, id: string) =>
  queryOptions({
    queryKey: [...inAssessments(org), 'one', id],
    queryFn: () => call(assessments.get, { params: { org, id } }),
  });

/** Always asked for again: a report must not show numbers from a while ago. */
export const reportQuery = (org: string, id: string) =>
  queryOptions({
    queryKey: [...inAssessments(org), 'report', id],
    queryFn: () => call(assessments.report, { params: { org, id } }),
    gcTime: 0,
  });

export function putAssessment(client: QueryClient, org: string, changed: AssessmentDetails) {
  client.setQueryData(assessmentQuery(org, changed.id).queryKey, changed);
  void refreshWork(client, org);
}

export const systemsQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'systems'],
    queryFn: () => call(systems.list, { params: { org } }),
  });
