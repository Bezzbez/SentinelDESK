import { Task, type ProjectDetails, type Role, type TaskDetails } from '@sentineldesk/contracts';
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
  'GET /orgs/halden/members': json({
    members: [mara, jun, priya].map(({ id, name }) => ({ id, name, role: 'member' })),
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
  atRisk: false,
  tasks: { total: 2, done: 1, late: 0 },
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
  version: 1,
  description: '',
  doneAt: null,
  ...more,
});

/** As lists have it: without what only the task's own page shows. */
export const listedTask = (n: number, more: Partial<TaskDetails> = {}): Task =>
  Task.strip().parse(task(n, more));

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
