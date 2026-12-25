import type { Home, Role } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { failure, json, renderPage } from '@/test/render';
import { listedTask, mara, signedIn } from '@/test/work';
import { OrganizationGate } from '../shell/organization';
import { BottomBar } from '../shell/navigation';
import { readFilters, toQuery } from '../tasks/filters';
import { HomePage } from './home-page';

let path = '/o/halden';
vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden' }),
  usePathname: () => path,
}));
afterEach(cleanup);

const late = listedTask(1, { late: true, owner: mara });
const home = (more: Partial<Home> = {}): Home => ({
  mine: { unfinished: 7, late: 1, dueSoon: 2 },
  projects: null,
  people: null,
  attention: { total: 1, tasks: [late] },
  next: [listedTask(2)],
  ...more,
});
const projects = { active: 4, atRisk: 3, tasks: { unfinished: 23, late: 12, dueSoon: 5 } };
const people = { active: 9, suspended: 1, openInvitations: 6 };

const render = (role: Role, answer: () => Response) =>
  renderPage(
    <OrganizationGate>
      <HomePage />
    </OrganizationGate>,
    { ...signedIn(role), 'GET /orgs/halden/home': answer },
  );
/** Every number on the page, with where it leads. */
const numbers = () =>
  ['Your tasks', 'Projects', 'People'].flatMap((name) => {
    const group = screen.queryByRole('region', { name });
    if (!group) return [];
    return within(group)
      .getAllByRole('listitem')
      .map((item) => [
        item.textContent,
        within(item).queryByRole('link')?.getAttribute('href') ?? null,
      ]);
  });

test('a member sees their own work, and each number leads to its list', async () => {
  render('member', json(home()));
  await screen.findByRole('heading', { level: 1, name: 'Needs attention today' });
  await screen.findByText('Your late tasks');
  const row = within(await screen.findByRole('list', { name: 'Late tasks' }));
  expect(row.getByRole('link', { name: 'Task 1' }).getAttribute('href')).toBe(
    `/o/halden/tasks/${late.id}`,
  );
  row.getByText('Customer portal');
  row.getByText('Late');
  within(screen.getByRole('list', { name: 'Your next tasks' })).getByRole('link', {
    name: 'Task 2',
  });
  // The late ones are already the list above.
  expect(numbers()).toEqual([
    ['7 unfinished', '/o/halden/tasks'],
    ['2 ending soon', '/o/halden/tasks?dueSoon=true'],
  ]);
});

test('a manager also sees the projects, and each number opens its list', async () => {
  render('manager', json(home({ projects, attention: { total: 12, tasks: [late] } })));
  const all = await screen.findByRole('link', { name: 'See all 12 late tasks' });
  expect(all.getAttribute('href')).toBe('/o/halden/tasks?owner=everyone&late=true');
  screen.getByText('Customer portal, owned by Mara Lindqvist');
  expect(numbers()).toEqual([
    ['7 unfinished', '/o/halden/tasks'],
    ['1 late', '/o/halden/tasks?late=true'],
    ['2 ending soon', '/o/halden/tasks?dueSoon=true'],
    ['4 active projects', '/o/halden/projects'],
    ['3 at risk', '/o/halden/projects?status=at-risk'],
    ['23 unfinished tasks', '/o/halden/tasks?owner=everyone'],
    ['5 tasks ending soon', '/o/halden/tasks?owner=everyone&dueSoon=true'],
  ]);
});

test('an admin also sees the people', async () => {
  render('admin', json(home({ projects, people })));
  await screen.findByText('Late tasks in every active project');
  await screen.findByRole('region', { name: 'People' });
  expect(numbers().slice(-3)).toEqual([
    ['9 active', '/o/halden/people?status=active'],
    ['1 suspended', '/o/halden/people?status=suspended'],
    ['6 invitations waiting', '/o/halden/people#invitations'],
  ]);
});

test('the addresses ask the API for exactly what was counted', () => {
  const asked = (address: string) => {
    const sent = Object.entries(toQuery(readFilters(new URLSearchParams(address))));
    return Object.fromEntries(sent.filter(([, value]) => value !== undefined));
  };
  expect(asked('')).toEqual({ owner: 'me', unfinished: 'true' });
  expect(asked('owner=everyone')).toEqual({ unfinished: 'true' });
  expect(asked('late=true')).toEqual({ owner: 'me', unfinished: 'true', late: 'true' });
  expect(asked('owner=everyone&dueSoon=true')).toEqual({ unfinished: 'true', dueSoon: 'true' });
});

test('a day without late tasks is calm', async () => {
  const none = { unfinished: 0, late: 0, dueSoon: 0 };
  render('member', json(home({ mine: none, attention: { total: 0, tasks: [] }, next: [] })));
  await screen.findByRole('heading', { name: 'Nothing is late' });
  screen.getByText('None of your tasks is past its end date.');
  screen.getByText(/You have no unfinished tasks\./);
  expect(screen.queryByText('Late')).toBeNull();
});

test('only late tasks left is not the same as nothing left', async () => {
  render('member', json(home({ next: [] })));
  await screen.findByText('All your unfinished tasks are late.');
});

test('an organization without active projects is led to the first step', async () => {
  const none = { unfinished: 0, late: 0, dueSoon: 0 };
  const start = { active: 0, atRisk: 0, tasks: none };
  render(
    'admin',
    json(
      home({ mine: none, projects: start, people, attention: { total: 0, tasks: [] }, next: [] }),
    ),
  );
  const link = await screen.findByRole('link', { name: 'Go to the projects' });
  expect(link.getAttribute('href')).toBe('/o/halden/projects');
});

test('a problem is explained and can be tried again', async () => {
  let answer = failure(403, 'NO', 'x');
  render('member', () => answer());
  await screen.findByText("Your role doesn't include this");
  cleanup();
  answer = failure(429, 'SLOW', 'Wait a moment.');
  render('member', () => answer());
  const again = await screen.findByRole('button', { name: 'Try again' });
  answer = json(home());
  fireEvent.click(again);
  await screen.findByRole('link', { name: 'Task 1' });
});

test('Home is the current place only on Home itself', () => {
  const halden = { name: 'Halden', slug: 'halden', role: 'member', membershipId: mara.id } as const;
  const user = { id: mara.id, name: 'Mara', email: 'm@h.example', isPlatformAdmin: false };
  const current = () => {
    cleanup();
    renderPage(
      <BottomBar me={{ stage: 'full', user, organizations: [halden] }} current={halden} />,
      {},
    );
    return [...document.querySelectorAll('[aria-current]')].map((place) => place.textContent);
  };
  expect(current()).toEqual(['Home']);
  path = '/o/halden/projects/portal';
  expect(current()).toEqual(['Projects']);
  path = '/o/halden/audit';
  expect(current()).toEqual(['More']);
});
