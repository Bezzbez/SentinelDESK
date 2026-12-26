import {
  Finding,
  Task,
  type AssessmentDetails,
  type FindingDetails,
  type ProjectDetails,
  type Role,
  type TaskDetails,
} from '@sentineldesk/contracts';
import { useSyncExternalStore } from 'react';
import { json } from './render';

/** Sample records for the tests of projects, tasks and teams. */
export const id = (n: number) => `3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f${String(n).padStart(4, '0')}`;
export const mara = { id: id(1), name: 'Mara Lindqvist', active: true };
export const jun = { id: id(2), name: 'Jun Park', active: true };
export const priya = { id: id(3), name: 'Priya Nair', active: true };

/** Signed in as Jun Park, with this role in Halden Systems. */
export const signedIn = (role: Role) => ({
  'GET /me': json({
    stage: 'full',
    user: { id: id(900), name: jun.name, email: 'jun@halden.example', isPlatformAdmin: false },
    organizations: [{ name: 'Halden Systems', slug: 'halden', role, membershipId: jun.id }],
  }),
  'GET /orgs/halden': json({
    name: 'Halden Systems',
    slug: 'halden',
    timeZone: 'Europe/Stockholm',
    version: 1,
  }),
  // The pages of a project and a task also ask for the findings there.
  ...Object.fromEntries(
    ['project=portal', ...[1, 2, 3, 4].map((n) => `task=${id(200 + n)}`)].map((query) => [
      `GET /orgs/halden/findings?${query}`,
      json({ findings: [], next: null }),
    ]),
  ),
  'GET /orgs/halden/members?limit=100': json({
    members: [mara, jun, priya].map(({ id, name }) => ({ id, name, role: 'member' })),
    next: null,
  }),
});

export const project = (more: Partial<ProjectDetails> = {}): ProjectDetails => ({
  id: id(100),
  slug: 'portal',
  name: 'Customer portal',
  summary: 'Billing and search',
  lead: mara,
  status: 'active',
  endsOn: '2027-01-22',
  health: null,
  tasks: { total: 2, done: 1, late: 0 },
  findings: { open: 0, critical: 0, conflicts: 0 },
  version: 3,
  members: [mara, jun],
  teams: [],
  people: [mara, jun, priya],
  ...more,
});

export const task = (n: number, more: Partial<TaskDetails> = {}): TaskDetails => ({
  id: id(200 + n),
  project: { slug: 'portal', name: 'Customer portal', status: 'active' },
  title: `Task ${n}`,
  owner: jun,
  status: 'todo',
  priority: 'normal',
  startsOn: '2026-12-01',
  endsOn: '2026-12-20',
  late: false,
  findings: { open: 0, worst: null, conflictOn: null },
  version: 1,
  description: '',
  doneAt: null,
  ...more,
});

/** As lists have it: without what only the task's own page shows. */
export const listedTask = (n: number, more: Partial<TaskDetails> = {}): Task =>
  Task.strip().parse(task(n, more));

const nothing = {
  edit: false,
  relax: false,
  lower: false,
  plan: false,
  advance: false,
  retest: false,
  confirm: false,
  finishTask: false,
  closeWithoutFix: false,
  reopen: false,
  addEvidence: false,
};
/** Planned in Task 1 and open. `may` says only what the person can do. */
export const finding = (
  n: number,
  { may, ...more }: Partial<Omit<FindingDetails, 'may'>> & { may?: Partial<typeof nothing> } = {},
): FindingDetails => ({
  number: n,
  title: `Finding ${n}`,
  severity: 'high',
  status: 'open',
  owner: jun,
  dueOn: '2026-12-22',
  overdue: false,
  system: { id: id(700), name: 'Billing API', kind: 'api' },
  assessment: { id: id(800), name: 'Winter test' },
  planned: true,
  task: {
    id: id(201),
    title: 'Task 1',
    status: 'todo',
    startsOn: '2026-12-01',
    endsOn: '2026-12-20',
    late: false,
    project: { slug: 'portal', name: 'Customer portal', status: 'active' },
  },
  daysShort: null,
  awaitsConfirmation: false,
  version: 4,
  description: '',
  fix: '',
  asvsRef: '',
  cycle: 1,
  createdAt: '2026-12-10T10:00:00.000Z',
  needsSecondPerson: more.severity === 'critical',
  retests: [],
  closures: [],
  evidence: [],
  taskAlsoFixes: [],
  involvedAs: null,
  ...more,
  may: { ...nothing, ...may },
});
export const unplanned = { planned: false, task: null } as const;

export const listedFinding = (n: number, more: Parameters<typeof finding>[1] = {}): Finding =>
  Finding.strip().parse(finding(n, more));

export const assessment = (more: Partial<AssessmentDetails> = {}): AssessmentDetails => ({
  id: id(800),
  name: 'Winter test',
  status: 'active',
  startsOn: '2026-12-01',
  endsOn: '2027-01-15',
  systems: [{ id: id(700), name: 'Billing API', kind: 'api' }],
  findings: { open: 1, total: 2 },
  version: 2,
  scope: 'Only the staging copy.',
  authorizedBy: 'Dana Holm',
  authorizationNote: '',
  participants: [mara],
  may: { manage: true, addFinding: true, report: true },
  ...more,
});

const watchers = new Set<() => void>();
/** The part of next/navigation that follows window.history.replaceState, as Next does itself. */
export function useAddress(): URLSearchParams {
  const search = useSyncExternalStore(
    (changed) => {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
    () => window.location.search,
  );
  return new URLSearchParams(search);
}
export function goTo(address: string) {
  History.prototype.replaceState.call(window.history, null, '', address);
  watchers.forEach((changed) => changed());
}
