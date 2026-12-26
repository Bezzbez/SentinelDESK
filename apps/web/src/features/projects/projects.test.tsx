import type { Project, ProjectDetails } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { failure, json, renderPage } from '@/test/render';
import { goTo, id, jun, mara, priya, project, signedIn, useAddress } from '@/test/work';
import { OrganizationGate } from '@/lib/organization';
import { ProjectPage } from './project-page';
import { Projects } from './projects';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden', project: 'portal' }),
  useSearchParams: () => useAddress(),
  useRouter: () => ({ push, replace }),
}));
beforeEach(() => goTo('/'));
afterEach(cleanup);

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const openMenu = async (item: string) => {
  fireEvent.keyDown(await screen.findByRole('button', { name: /^Actions for/ }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
};
const team = { id: id(50), name: 'Security', members: [priya], version: 1 };
const listed = (more: Partial<Project> = {}): Project => {
  const { id, slug, name, summary, lead, status, endsOn, health, findings, tasks, version } =
    project();
  return {
    id,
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
    ...more,
  };
};
const renderPages = (page: 'list' | 'one', role: 'manager' | 'member', answers = {}) =>
  renderPage(
    <OrganizationGate>{page === 'list' ? <Projects /> : <ProjectPage />}</OrganizationGate>,
    {
      ...signedIn(role),
      'GET /orgs/halden/teams': json({ teams: [team] }),
      'GET /orgs/halden/projects/portal': json(project()),
      'GET /orgs/halden/tasks?project=portal&limit=100': json({ tasks: [], next: null }),
      ...answers,
    },
  );

test('a card tells progress and risk in words, and members get no button', async () => {
  renderPages('list', 'member', {
    'GET /orgs/halden/projects?status=active': json({
      projects: [listed({ health: 'at_risk', tasks: { total: 4, done: 1, late: 2 } })],
      next: null,
    }),
  });
  await screen.findByText('1 of 4 tasks done');
  screen.getByText('At risk, 2 late tasks');
  expect(screen.getByRole('link', { name: 'Customer portal' }).getAttribute('href')).toBe(
    '/o/halden/projects/portal',
  );
  expect(screen.queryByRole('button', { name: 'New project' })).toBeNull();
});

test('the address chooses the archive, which says what belongs there', async () => {
  goTo('/?status=archived');
  renderPages('list', 'member', {
    'GET /orgs/halden/projects?status=archived': json({ projects: [], next: null }),
  });
  await screen.findByText('The archive is empty');
});

test('at risk has its own list', async () => {
  goTo('/?status=at-risk');
  renderPages('list', 'member', {
    'GET /orgs/halden/projects?health=at_risk': json({
      projects: [listed({ health: 'at_risk', tasks: { total: 4, done: 1, late: 1 } })],
      next: null,
    }),
  });
  await screen.findByRole('list', { name: 'Projects at risk' });
  screen.getByText('At risk, 1 late task');
  expect(screen.getByRole('link', { name: 'At risk' }).getAttribute('aria-current')).toBe('page');
});

test('the search stays while I look into another list, and clearing shows everything', async () => {
  goTo('/?search=portal');
  vi.spyOn(window.history, 'replaceState').mockImplementation((_state, _title, url) =>
    goTo(String(url)),
  );
  renderPages('list', 'manager', {
    'GET /orgs/halden/projects?status=active&search=portal': json({
      projects: [listed()],
      next: null,
    }),
    'GET /orgs/halden/projects?status=active&search=nothing': json({ projects: [], next: null }),
    'GET /orgs/halden/projects?status=active': json({
      projects: [listed(), listed({ id: id(7), slug: 'other', name: 'Other work' })],
      next: null,
    }),
  });
  await screen.findByRole('link', { name: 'Customer portal' });
  expect(screen.getByRole('link', { name: 'Archived' }).getAttribute('href')).toBe(
    '/o/halden/projects?status=archived&search=portal',
  );
  const field = screen.getByLabelText<HTMLInputElement>('Search projects by name or summary');
  expect(field.value).toBe('portal');
  fireEvent.change(field, { target: { value: 'nothing ' } });
  await screen.findByRole('heading', { name: 'No matching projects' });
  press('Show all of this list');
  await screen.findByRole('link', { name: 'Other work' });
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
});

test('the browser tab says which project it is, and stops when I leave', async () => {
  document.title = 'Project · SentinelDesk';
  renderPages('one', 'member');
  await screen.findByRole('heading', { name: 'Customer portal' });
  expect(document.title).toBe('Customer portal · SentinelDesk');
  cleanup();
  expect(document.title).toBe('Project · SentinelDesk');
});

test('a manager creates a project and lands on its page', async () => {
  const { requests } = renderPages('list', 'manager', {
    'GET /orgs/halden/projects?status=active': json({ projects: [], next: null }),
    'POST /orgs/halden/projects': json(project({ name: 'North', slug: 'north' })),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'New project' }));
  fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'North' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Priya Nair' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Security' }));
  press('Create the project');
  await waitFor(() => expect(push).toHaveBeenCalledWith('/o/halden/projects/north'));
  expect(requests.find(({ body }) => body)?.body).toEqual({
    name: 'North',
    summary: '',
    leadId: jun.id,
    endsOn: null,
    memberIds: [priya.id],
    teamIds: [team.id],
  });
});

test('someone who cannot see the project yet can become its lead', async () => {
  const { requests } = renderPages('one', 'manager', {
    'GET /orgs/halden/projects/portal': json(project({ people: [mara, jun] })),
    'PATCH /orgs/halden/projects/portal': json(project({ lead: priya, version: 4 })),
  });
  await openMenu('Edit the project');
  const lead = await screen.findByLabelText<HTMLSelectElement>('Lead');
  expect([...lead.options].map(({ text }) => text)).toEqual([mara.name, jun.name, priya.name]);
  expect(lead.value).toBe(mara.id);
  screen.getByText('Gets access to the project, if they have none yet.');
  fireEvent.change(lead, { target: { value: priya.id } });
  press('Save the project');
  await screen.findByText('Project saved.');
  expect(requests.find(({ body }) => body)?.body).toMatchObject({ leadId: priya.id, version: 3 });
});

test('a lead who was suspended stays in the list until someone replaces them', async () => {
  const former = { id: id(9), name: 'Sofia Reyes', active: false };
  renderPages('one', 'manager', {
    'GET /orgs/halden/projects/portal': json(project({ lead: former })),
  });
  await openMenu('Edit the project');
  const lead = await screen.findByLabelText<HTMLSelectElement>('Lead');
  expect([lead.value, lead.options.length]).toEqual([former.id, 4]);
});

test('access sends only what changed, and leads me away after I lock myself out', async () => {
  const { requests } = renderPages('one', 'manager', {
    'POST /orgs/halden/projects/portal/access': json(project({ members: [mara, priya] })),
  });
  await openMenu('Manage access');
  const lead = await screen.findByRole<HTMLInputElement>('checkbox', { name: /Mara Lindqvist/ });
  expect(lead.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Priya Nair' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Jun Park' }));
  screen.getByText('You will lose access to this project yourself');
  press('Save the access');
  await screen.findByText('Access saved. You can no longer see Customer portal.');
  expect(replace).toHaveBeenCalledWith('/o/halden/projects');
  expect(requests.find(({ body }) => body)?.body).toEqual({
    addMembers: [priya.id],
    removeMembers: [jun.id],
    addTeams: [],
    removeTeams: [],
  });
});

test('someone who became the lead meanwhile stays, and I can save again', async () => {
  let now = project({ members: [mara, jun, priya] });
  const { requests } = renderPages('one', 'manager', {
    'GET /orgs/halden/projects/portal': () => json(now)(),
    'POST /orgs/halden/projects/portal/access': () => {
      if (now.lead.id === priya.id) return json(now)();
      now = { ...now, lead: priya, version: 4 };
      return failure(409, 'LEAD_STAYS', 'Priya Nair leads this project.')();
    },
  });
  await openMenu('Manage access');
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Priya Nair' }));
  press('Save the access');
  await screen.findByText('Priya Nair leads this project.');
  const lead = await screen.findByRole<HTMLInputElement>('checkbox', {
    name: /Priya Nair ?Leads the project/,
  });
  expect(lead.checked).toBe(true);
  press('Save the access');
  await screen.findByText('Access saved.');
  expect(requests.filter(({ body }) => body)[1]?.body).toMatchObject({ removeMembers: [] });
});

test('completing says how many tasks are unfinished, and then only reopening is left', async () => {
  let now: ProjectDetails = project({ tasks: { total: 5, done: 2, late: 0 } });
  const { requests } = renderPages('one', 'manager', {
    'GET /orgs/halden/projects/portal': () => json(now)(),
    'POST /orgs/halden/projects/portal/status': () => {
      now = { ...now, status: 'completed', version: 4 };
      return json(now)();
    },
  });
  await openMenu('Complete the project');
  await screen.findByText('3 tasks of 5 are unfinished.');
  press('Complete the project');
  await screen.findByText(/This project is completed. Nothing in it can change/);
  expect(requests.find(({ body }) => body)?.body).toEqual({ status: 'completed', version: 3 });
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
    'Archive',
    'Reopen',
  ]);
});

test('a member sees the project without any action', async () => {
  renderPages('one', 'member');
  await screen.findByText('A manager plans the work of this project here.');
  expect(screen.queryAllByRole('button')).toEqual([]);
});
