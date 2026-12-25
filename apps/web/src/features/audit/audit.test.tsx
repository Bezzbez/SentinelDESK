import type { AuditEvent, Role } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { catchDownloads, file } from '@/test/file';
import { failure, json, renderPage } from '@/test/render';
import { goTo, id, priya, project, signedIn, useAddress } from '@/test/work';
import { OrganizationGate } from '../shell/organization';
import { AuditTrail } from './audit-trail';
import { readFilters, startFilters, toAddress, toQuery } from './filters';

vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden' }),
  useSearchParams: () => useAddress(),
}));
beforeEach(() => {
  goTo('/');
  vi.spyOn(window.history, 'replaceState').mockImplementation((_state, _title, url) =>
    goTo(String(url)),
  );
});
afterEach(cleanup);

const portal = { slug: 'portal', name: 'Customer portal' };
const event = (n: number, more: Partial<AuditEvent> = {}): AuditEvent => ({
  id: id(500 + n),
  // One minute past midnight in Stockholm, and still the day before in UTC.
  at: '2026-12-23T23:01:00.000Z',
  actor: 'Mara Lindqvist',
  actorNow: null,
  action: 'task.created',
  changes: {},
  record: { kind: 'task', id: id(200 + n), name: `Task ${n}`, project: portal, number: null },
  reason: null,
  ...more,
});
const list = (events: AuditEvent[], next: string | null = null) => json({ events, next });
const route = 'GET /orgs/halden/audit';
const {
  id: projectId,
  slug,
  name,
  summary,
  lead,
  status,
  endsOn,
  health,
  findings,
  tasks,
  version,
} = project();
const listed = {
  id: projectId,
  slug,
  name,
  summary,
  lead,
  status,
  endsOn,
  health,
  findings,
  tasks,
  version,
};

const render = (role: Role, answers: Record<string, () => Response>) =>
  renderPage(
    <OrganizationGate>
      <AuditTrail />
    </OrganizationGate>,
    {
      ...signedIn(role),
      'GET /orgs/halden/projects?status=active': json({ projects: [listed], next: null }),
      'GET /orgs/halden/projects?status=completed': json({ projects: [], next: null }),
      'GET /orgs/halden/projects?status=archived': json({ projects: [], next: null }),
      ...answers,
    },
  );
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const options = (label: string) =>
  within(screen.getByLabelText(label))
    .getAllByRole('option')
    .map((option) => option.textContent);

test('filters go to the address and back, and nonsense in it is ignored', () => {
  expect(toAddress(startFilters)).toBe('');
  const filters = {
    actor: priya.id,
    kind: 'task' as const,
    project: 'portal',
    from: '2026-12-01',
    to: '2026-12-24',
  };
  const address = `?actor=${priya.id}&kind=task&project=portal&from=2026-12-01&to=2026-12-24`;
  expect(toAddress(filters)).toBe(address);
  expect(readFilters(new URLSearchParams(address))).toEqual(filters);
  expect(toQuery(filters)).toEqual(filters);
  expect(
    readFilters(new URLSearchParams('actor=x&kind=cat&project=../a&from=2026-02-30&to=x')),
  ).toEqual(startFilters);
});

test('a row tells who, what, which record, when and why', async () => {
  render('admin', {
    [route]: list([
      event(1, { actorNow: 'Mara Berg', reason: 'Sample data' }),
      event(2, {
        action: 'member.suspended',
        record: { kind: 'member', id: priya.id, name: 'Priya Nair', project: null, number: null },
      }),
      event(3, {
        action: 'project.created',
        record: { kind: 'project', id: id(100), name: portal.name, project: portal, number: null },
      }),
      event(4, {
        action: 'team.renamed',
        record: { kind: 'team', id: id(50), name: 'Security', project: null, number: null },
      }),
      event(5, {
        action: 'finding.reopened',
        record: { kind: 'finding', id: id(51), name: 'Open door', project: null, number: 6 },
      }),
    ]),
  });
  await screen.findByText(/Everything that changed in this organization/);
  await screen.findByText(/time zone \(Europe, Stockholm\)/);
  const first = (await screen.findByRole('link', { name: 'Task 1' })).closest('tr')!;
  within(first).getByText(/now called Mara Berg/);
  within(first).getByText('created the task');
  const finding = screen.getByRole('link', { name: 'Open door' });
  expect(finding.getAttribute('href')).toBe('/o/halden/findings/6');
  within(finding.closest('tr')!).getByText(/SD-6/);
  within(first).getByText('Task in Customer portal');
  within(first).getByText('Reason: Sample data');
  within(first).getByText('24 Dec 2026, 00:01');
  const page = (link: string) => screen.getByRole('link', { name: link }).getAttribute('href');
  expect(page('Task 1')).toBe(`/o/halden/tasks/${id(201)}`);
  expect(page('Priya Nair')).toBe('/o/halden/people');
  expect(page('Customer portal')).toBe('/o/halden/projects/portal');
  expect(page('Security')).toBe('/o/halden/people/teams');
});

test('a hidden record has no link and no guess, and an unknown kind keeps its name', async () => {
  const hidden = { id: id(9), name: null, project: null, number: null };
  render('member', {
    [route]: list([
      event(1, { action: 'task.updated', record: { kind: 'task', ...hidden } }),
      event(2, { action: 'finding.eaten', record: { kind: 'finding', ...hidden } }),
    ]),
  });
  await screen.findByText('changed the task');
  screen.getByText("did something that this page can't describe (finding.eaten)");
  expect(screen.getAllByRole('cell', { name: /^Finding/ })).toHaveLength(1);
  expect(screen.getAllByText('Deleted, or not open to you')).toHaveLength(2);
  expect(screen.queryAllByRole('link')).toEqual([]);
});

test('a filter changes the address and the question, and can be cleared', async () => {
  render('admin', {
    [route]: list([event(1)], 'two'),
    [`${route}?cursor=two`]: list([event(2)]),
    [`${route}?actor=${priya.id}`]: list([event(3)]),
    [`${route}?actor=${priya.id}&kind=team`]: list([]),
  });
  await screen.findByRole('link', { name: 'Task 1' });
  screen.getByText('Newest 1 change');
  fireEvent.click(screen.getByRole('button', { name: 'Show older changes' }));
  await screen.findByRole('link', { name: 'Task 2' });
  screen.getByText('All 2 changes are shown.');

  choose('Person', priya.id);
  await screen.findByRole('link', { name: 'Task 3' });
  choose('Kind of record', 'team');
  await screen.findByRole('heading', { name: 'No matching changes' });
  expect(window.location.search).toBe(`?actor=${priya.id}&kind=team`);
  fireEvent.click(screen.getByRole('button', { name: 'Clear the filters' }));
  await screen.findByRole('link', { name: 'Task 1' });
  expect(window.location.search).toBe('');
});

test('a last day before the first is explained at once, without asking the API', async () => {
  goTo('/?from=2026-12-10');
  const { requests } = render('manager', {
    [`${route}?from=2026-12-10`]: list([event(1)]),
    [`${route}?from=2026-12-10&to=2026-12-12`]: list([event(2)]),
  });
  await screen.findByRole('link', { name: 'Task 1' });
  choose('To', '2026-12-09');
  await screen.findByText('The last day must not be before the first day.');
  expect(screen.getByLabelText('To').getAttribute('aria-invalid')).toBe('true');
  expect(screen.queryByRole('link', { name: 'Task 1' })).toBeNull();
  choose('To', '2026-12-12');
  await screen.findByRole('link', { name: 'Task 2' });
  expect(requests.some(({ route }) => route.includes('to=2026-12-09'))).toBe(false);
});

test('each role is told what the trail holds and gets only filters that fit', async () => {
  render('manager', { [route]: list([]) });
  await screen.findByText(
    /What changed in the projects, tasks, findings and assessments you can see/,
  );
  await screen.findByRole('heading', { name: 'Nothing has changed yet' });
  expect(options('Kind of record')).toEqual([
    'Every kind',
    'Project',
    'Task',
    'Finding',
    'Assessment',
  ]);
  await waitFor(() => expect(options('Person')).toContain('Priya Nair'));
  cleanup();

  // A link from a manager still shows a member their own events.
  goTo(`/?actor=${priya.id}`);
  render('member', { [route]: list([]) });
  await screen.findByText(/What you did yourself/);
  await screen.findByRole('heading', { name: 'Nothing has changed yet' });
  expect(screen.queryByLabelText('Person')).toBeNull();
});

test('a trail that cannot be loaded says so', async () => {
  render('member', { [route]: failure(403, 'NO', 'x') });
  await screen.findByText("Your role doesn't include this");
});

test('an admin downloads the trail with the filters of the page, and nobody else can', async () => {
  const names = catchDownloads();
  goTo('/?kind=task');
  const answers = {
    [`${route}?kind=task`]: list([event(1)]),
    'POST /orgs/halden/audit/export?kind=task': file('audit-trail-halden.csv', 1),
  };
  render('admin', answers);
  fireEvent.click(await screen.findByRole('button', { name: 'Download as CSV' }));
  await screen.findByText('Downloaded 1 change.');
  expect(names).toEqual(['audit-trail-halden.csv']);
  cleanup();

  render('manager', answers);
  await screen.findByRole('table');
  expect(screen.queryByRole('button', { name: 'Download as CSV' })).toBeNull();
});
