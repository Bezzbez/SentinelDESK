import type { AssessmentDetails, Role } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { failure, json, renderPage } from '@/test/render';
import { assessment, finding, goTo, id, jun, mara, priya, signedIn, useAddress } from '@/test/work';
import { Systems } from '../findings/systems';
import { OrganizationGate } from '../shell/organization';
import { AssessmentPage } from './assessment-page';
import { Assessments } from './assessments';
import { Report } from './report';

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden', id: assessment().id }),
  useRouter: () => router,
  useSearchParams: () => useAddress(),
}));
afterEach(() => {
  cleanup();
  router.push.mockClear();
  router.replace.mockClear();
});

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** The page behind a dialog has sections with the same names. */
const field = (label: string | RegExp) =>
  screen.getByLabelText<HTMLInputElement>(label, { selector: 'input, textarea, select' });
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const pick = (item: string) => {
  fireEvent.keyDown(screen.getByRole('button', { name: /^Actions for/ }), { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};
const system = {
  id: id(700),
  name: 'Billing API',
  kind: 'api',
  environment: 'staging',
  version: 3,
};
const address = `/orgs/halden/assessments/${id(800)}`;
const render = (page: React.ReactNode, role: Role, answers: Record<string, () => Response>) =>
  renderPage(<OrganizationGate>{page}</OrganizationGate>, {
    ...signedIn(role),
    'GET /orgs/halden/systems': json({ systems: [system] }),
    [`GET /orgs/halden/findings?assessment=${id(800)}`]: json({ findings: [], next: null }),
    ...answers,
  });
const renderOne = (
  role: Role,
  shown: AssessmentDetails,
  answers: Record<string, () => Response> = {},
) => render(<AssessmentPage />, role, { [`GET ${address}`]: json(shown), ...answers });

test('a member without assessments learns how to get one, and cannot make one', async () => {
  render(<Assessments />, 'member', {
    'GET /orgs/halden/assessments': json({ assessments: [], next: null }),
  });
  await screen.findByText('An assessment appears here when a manager adds you to it.');
  expect(screen.queryByRole('button', { name: 'New assessment' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Systems' })).toBeNull();
});

test('the chosen status is in the address', async () => {
  goTo('/?status=completed');
  render(<Assessments />, 'member', {
    'GET /orgs/halden/assessments?status=completed': json({ assessments: [], next: null }),
  });
  await screen.findByRole('heading', { name: 'No assessments with this status' });
  goTo('/');
});

test('a manager writes a draft with its systems and people', async () => {
  const { requests } = render(<Assessments />, 'manager', {
    'GET /orgs/halden/assessments': json({ assessments: [], next: null }),
    'POST /orgs/halden/assessments': json(assessment({ status: 'draft' })),
  });
  await screen.findByRole('heading', { name: 'No assessments yet' });
  press('New assessment');
  await screen.findByLabelText('Name');
  type('Name', 'Winter test');
  type('End date', '2099-01-01');
  type('Scope', 'Only the staging copy.');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Billing API' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Priya Nair' }));
  press('Save the draft');
  await waitFor(() =>
    expect(router.push).toHaveBeenCalledWith(`/o/halden/findings/assessments/${id(800)}`),
  );
  expect(requests.find(({ route }) => route.startsWith('POST'))!.body).toMatchObject({
    name: 'Winter test',
    systemIds: [id(700)],
    // The creator takes part anyway.
    participantIds: [priya.id],
  });
});

test('a member who takes part sees it without any management', async () => {
  renderOne(
    'member',
    assessment({ may: { manage: false, addFinding: true, report: false }, scope: 'A <b>b</b>' }),
  );
  await screen.findByRole('heading', { level: 1, name: 'Winter test' });
  screen.getByText('A <b>b</b>');
  screen.getByRole('button', { name: 'New finding' });
  expect(screen.queryByRole('button', { name: /^Actions/ })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Report' })).toBeNull();
});

test('starting is refused with the reason, and completing cannot be found in a draft', async () => {
  const draft = assessment({
    status: 'draft',
    authorizedBy: '',
    may: { manage: true, addFinding: false, report: true },
  });
  renderOne('manager', draft, {});
  await screen.findByText('Not written down yet');
  press('Start');
  // What the API would refuse is not offered. What is missing can be filled in from here.
  screen.getByText('Still missing: who authorized it.');
  expect(screen.queryByRole('button', { name: 'Start the assessment' })).toBeNull();
  press('Edit the assessment');
  fireEvent.keyDown(await screen.findByRole('dialog', { name: /^Edit/ }), { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.keyDown(screen.getByRole('button', { name: /^Actions for/ }), { key: 'Enter' });
  expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
    'Edit the assessment',
    'Change who takes part',
  ]);
});

test('after a clash the typed scope stays, and only real changes are shown', async () => {
  let answer = failure(409, 'CHANGED_MEANWHILE', 'x');
  let shown = assessment();
  const { requests } = render(<AssessmentPage />, 'manager', {
    [`GET ${address}`]: () => json(shown)(),
    [`PATCH ${address}`]: () => answer(),
  });
  await screen.findByRole('heading', { level: 1, name: 'Winter test' });
  pick('Edit the assessment');
  await screen.findByRole('textbox', { name: 'Scope' });
  type('Scope', 'My scope');
  shown = assessment({ name: 'Spring test', version: 3 });
  press('Save the assessment');
  await screen.findByText('Name, as someone else saved it');
  expect(screen.queryByText('Systems, as someone else saved it')).toBeNull();
  expect(field('Scope').value).toBe('My scope');
  answer = json(assessment({ name: 'Spring test', scope: 'My scope', version: 4 }));
  press('Save the assessment');
  await screen.findByText('Assessment saved.');
  expect(requests.filter(({ route }) => route.startsWith('PATCH')).at(-1)!.body).toMatchObject({
    name: 'Spring test',
    scope: 'My scope',
    systemIds: [id(700)],
    version: 3,
  });
});

test('leaving an assessment warns first, and then leads away', async () => {
  const { requests } = renderOne('manager', assessment({ participants: [mara, jun] }), {
    [`POST ${address}/participants`]: json(assessment()),
  });
  await screen.findByRole('heading', { level: 1, name: 'Winter test' });
  pick('Change who takes part');
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Jun Park' }));
  screen.getByText('You will lose access to this assessment yourself');
  press('Save the people');
  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith('/o/halden/findings/assessments'),
  );
  expect(requests.find(({ route }) => route.startsWith('POST'))!.body).toEqual({
    add: [],
    remove: [jun.id],
  });
});

test('the report prints what the API counted, not what the page could guess', async () => {
  const { may, involvedAs, taskAlsoFixes, version, ...reported } = finding(6);
  void [may, involvedAs, taskAlsoFixes, version];
  render(<Report />, 'manager', {
    [`GET ${address}/report`]: json({
      assessment: assessment(),
      generatedAt: '2026-12-24T10:00:00.000Z',
      generatedBy: 'Jun Park',
      numbers: {
        total: 9,
        open: 5,
        fixed: 3,
        closedWithoutFix: 1,
        bySeverity: {
          critical: { open: 1, total: 2 },
          high: { open: 4, total: 4 },
          medium: { open: 0, total: 3 },
          low: { open: 0, total: 0 },
        },
      },
      findings: [reported],
    }),
  });
  const result = within(await screen.findByRole('region', { name: 'Result' }));
  expect(result.getAllByRole('definition').map((one) => one.textContent)).toEqual([
    '9',
    '5',
    '3',
    '1',
  ]);
  result.getByRole('row', { name: 'Critical 1 2' });
  screen.getByText(/^Made by Jun Park on 24 Dec 2026, 11:00, Europe\/Stockholm time\./);
  screen.getByRole('heading', { name: 'Finding 6' });
  screen.getByRole('button', { name: 'Print or save as PDF' });
});

test('a system is edited with the version that was shown', async () => {
  const { requests } = render(<Systems />, 'admin', {
    [`PATCH /orgs/halden/systems/${id(700)}`]: json({ ...system, name: 'Payments', version: 4 }),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Billing API' }));
  type('Name', 'Payments');
  press('Save the system');
  await screen.findByText('Payments is saved.');
  expect(requests.find(({ route }) => route.startsWith('PATCH'))!.body).toEqual({
    name: 'Payments',
    kind: 'api',
    environment: 'staging',
    version: 3,
  });
});
