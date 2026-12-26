import * as contracts from '@sentineldesk/contracts';
import type { FindingDetails, Role } from '@sentineldesk/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { z } from 'zod';
import { empty, failure, json, renderPage } from '@/test/render';
import {
  assessment,
  finding,
  goTo,
  id,
  jun,
  listedFinding,
  listedTask,
  mara,
  priya,
  project,
  signedIn,
  unplanned,
  useAddress,
} from '@/test/work';
import { forgetLists, lastList, useKeepList } from '@/lib/list-address';
import { OrganizationGate } from '@/lib/organization';
import { readFilters, startFilters, toAddress, toQuery } from './filters';
import { FindingPage } from './finding-page';
import { Findings } from './findings';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden', number: '6' }),
  useSearchParams: () => useAddress(),
  useRouter: () => ({ push, replace: vi.fn() }),
}));
beforeEach(() => {
  goTo('/');
  vi.spyOn(window.history, 'replaceState').mockImplementation((_state, _title, url) =>
    goTo(String(url)),
  );
});
afterEach(() => {
  cleanup();
  push.mockClear();
});

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { selector: 'input, textarea, select' }), {
    target: { value },
  });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pick = (menu: string, item: string) => {
  fireEvent.keyDown(screen.getByRole('button', { name: menu }), { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};

// ---------- The list ----------

const numbers = {
  critical: { open: 1, total: 2 },
  high: { open: 4, total: 5 },
  medium: { open: 0, total: 0 },
  low: { open: 2, total: 2 },
};
const list = (findings: unknown[], next: string | null = null) => json({ findings, next });
const openRoute = 'GET /orgs/halden/findings?open=true';
const noProjects = json({ projects: [], next: null });
const renderList = (role: Role, answers: Record<string, () => Response>) =>
  renderPage(
    <OrganizationGate>
      <Findings />
    </OrganizationGate>,
    {
      ...signedIn(role),
      'GET /orgs/halden/findings/numbers': json(numbers),
      'GET /orgs/halden/assessments?status=active': json({ assessments: [], next: null }),
      'GET /orgs/halden/projects?status=active': noProjects,
      'GET /orgs/halden/projects?status=completed': noProjects,
      'GET /orgs/halden/projects?status=archived': noProjects,
      ...answers,
    },
  );

test('filters go to the address and back, and ask exactly for what they say', () => {
  expect(toAddress(startFilters)).toBe('');
  const asked = (address: string) =>
    JSON.parse(JSON.stringify(toQuery(readFilters(new URLSearchParams(address))))) as unknown;
  expect(asked('')).toEqual({ open: 'true' });
  expect(asked('status=any')).toEqual({});
  expect(asked('status=closed&severity=high&owner=me&project=portal')).toEqual({
    status: 'closed',
    severity: 'high',
    owner: 'me',
    project: 'portal',
  });
  expect(asked('plan=conflict')).toEqual({ open: 'true', conflict: 'true' });
  expect(asked('plan=none')).toEqual({ open: 'true', unplanned: 'true' });
  expect(asked('status=x&severity=worst&owner=../a&plan=1&project=../b')).toEqual({ open: 'true' });
});

test('a row says how bad, where, when and what fixes it, as far as I may know', async () => {
  renderList('member', {
    [openRoute]: list([
      listedFinding(6, { severity: 'critical', overdue: true }),
      listedFinding(7, { dueOn: '2026-12-15', daysShort: 5 }),
      listedFinding(8, unplanned),
      listedFinding(9, { planned: true, task: null }),
    ]),
  });
  const row = async (name: string) =>
    within((await screen.findByRole('link', { name })).closest('tr')!);
  const first = await row('Finding 6');
  first.getByText('Critical');
  first.getByText('SD-6, Billing API');
  first.getByText('Overdue');
  expect(first.getByRole('link', { name: 'Task 1' }).getAttribute('href')).toBe(
    `/o/halden/tasks/${id(201)}`,
  );
  (await row('Finding 7')).getByText('Fix 5 days too late');
  (await row('Finding 8')).getByText('No task yet');
  (await row('Finding 9')).getByText("A project that you can't see");
  screen.getByText('4 findings');
  // Nothing to record a finding in.
  expect(screen.queryByRole('button', { name: 'New finding' })).toBeNull();
});

test('a severity is a number and a filter, and pressing it again takes it away', async () => {
  renderList('manager', {
    [openRoute]: list([listedFinding(6)]),
    'GET /orgs/halden/findings?severity=low&open=true': list([]),
  });
  await screen.findByRole('link', { name: 'Finding 6' });
  const low = screen.getByRole('button', { name: /^Low 2 open of 2$/ });
  fireEvent.click(low);
  await screen.findByRole('heading', { name: 'No matching findings' });
  expect(window.location.search).toBe('?severity=low');
  expect(low.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(low);
  await screen.findByRole('link', { name: 'Finding 6' });
  expect(window.location.search).toBe('');
});

test('a new finding goes into the chosen assessment, with one of its systems', async () => {
  const other = assessment({
    id: id(801),
    name: 'Portal test',
    systems: [{ id: id(701), name: 'Portal', kind: 'web' }],
  });
  const listed = [assessment(), other].map(
    ({ id, name, status, startsOn, endsOn, systems, findings, version }) => ({
      ...{ id, name, status, startsOn, endsOn, systems, findings, version },
    }),
  );
  const { requests } = renderList('member', {
    [openRoute]: list([]),
    'GET /orgs/halden/assessments?status=active': json({ assessments: listed, next: null }),
    [`POST /orgs/halden/assessments/${id(801)}/findings`]: json(finding(15)),
  });
  await screen.findByRole('heading', { name: 'No open findings' });
  fireEvent.click(await screen.findByRole('button', { name: 'New finding' }));
  type('Assessment', id(801));
  type('Title', 'Open door');
  type('Severity', 'high');
  press('Record the finding');
  await screen.findByText('Choose a date.');
  type('Due date', '2027-01-10');
  press('Record the finding');
  await waitFor(() => expect(push).toHaveBeenCalledWith('/o/halden/findings/15'));
  expect(requests.find(({ route }) => route.startsWith('POST'))!.body).toEqual({
    title: 'Open door',
    description: '',
    fix: '',
    severity: 'high',
    systemId: id(701),
    ownerId: jun.id,
    dueOn: '2027-01-10',
    asvsRef: '',
  });
});

// ---------- One finding ----------

const address = '/orgs/halden/findings/6';
const renderFinding = (
  role: Role,
  shown: FindingDetails,
  answers: Record<string, () => Response | Promise<Response>> = {},
) =>
  renderPage(
    <OrganizationGate>
      <FindingPage />
    </OrganizationGate>,
    {
      ...signedIn(role),
      [`GET ${address}`]: json(shown),
      [`GET ${address}/history?limit=20`]: json({ events: [], next: null }),
      ...answers,
    },
  );
const sent = (requests: { route: string; body: unknown }[], method = 'POST') =>
  requests.filter(({ route }) => route.startsWith(method)).map(({ body }) => body);

test('the page offers only what the API says I may do', async () => {
  renderFinding('member', finding(6));
  await screen.findByRole('heading', { level: 1, name: 'Finding 6' });
  screen.getByText('Only Jun Park, a manager or an admin can move this finding forward.');
  for (const name of [/^Actions/, /start/i, /retest/i, /reopen/i, /add evidence/i, /plan/i])
    expect(screen.queryByRole('button', { name })).toBeNull();
});

test.each([
  ['owner', /^You owned this finding, so someone else/],
  ['task_owner', /^You owned the task that fixes this, so someone else/],
  ['sender', /^You sent this fix to retest, so someone else/],
] as const)('whoever was involved as %s is told why they cannot retest', async (role, words) => {
  renderFinding('manager', finding(6, { status: 'retest', involvedAs: role }));
  await screen.findByText(words);
  expect(screen.queryByRole('button', { name: 'Record a retest' })).toBeNull();
});

test('a step is sent with the version I saw, and a clash is explained', async () => {
  let answer = failure(409, 'CHANGED_MEANWHILE', 'x');
  let shown = finding(6, { status: 'in_progress', may: { advance: true } });
  const { requests } = renderFinding('manager', shown, {
    [`GET ${address}`]: () => json(shown)(),
    [`POST ${address}/status`]: () => answer(),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Send to retest' }));
  await screen.findByText(/^Someone else changed this finding first\./);
  shown = finding(6, { status: 'retest', version: 5 });
  answer = json(shown);
  // A second click right after the first one is a double click, and does nothing.
  press('Send to retest');
  await pause(700);
  press('Send to retest');
  await screen.findByText('Sent to retest. The people who can test it are told.');
  expect(sent(requests)).toEqual([
    { status: 'retest', version: 4 },
    { status: 'retest', version: 4 },
  ]);
  expect(document.querySelector('[aria-current=step]')!.textContent).toBe('Retest');
  // Its button is gone, and focus did not get lost with it.
  expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Status' }));
});

test('a retest names me, sends no tester, and can finish the task', async () => {
  const waiting = finding(6, {
    severity: 'high',
    status: 'retest',
    may: { retest: true, finishTask: true },
  });
  let answer = failure(409, 'RETEST_NEEDS_EVIDENCE', 'Add a link to the evidence.');
  const { requests } = renderFinding('manager', waiting, {
    [`POST ${address}/retests`]: () => answer(),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Record a retest' }));
  screen.getByText(/^Recorded under your name, Jun Park\./);
  screen.getByText(/^Needed to close a finding with severity High\./);
  type('Link to the evidence', 'http://notes.example/1');
  press('Record the retest');
  await screen.findByText('Describe what you tested and what happened.');
  // The answer cannot be changed afterwards, so nothing is chosen in advance.
  screen.getByText('Choose what the retest showed.');
  fireEvent.click(screen.getByRole('radio', { name: /^Passed/ }));
  type('What did you test?', 'Ran it again.');
  press('Record the retest');
  await screen.findByText('Write at least 15 characters. You wrote 13.');
  screen.getByText(/^Enter a link that starts with https/);
  type('What did you test?', 'Asked for the report of another customer.');
  type('Link to the evidence', '');
  press('Record the retest');
  await screen.findByText('Add a link to the evidence.');
  answer = json(finding(6, { status: 'closed', version: 6 }));
  type('Link to the evidence', 'https://notes.example/1');
  press('Record the retest');
  await screen.findByText('SD-6 passed its retest and is closed.');
  expect(sent(requests).at(-1)).toEqual({
    result: 'passed',
    notes: 'Asked for the report of another customer.',
    evidenceUrl: 'https://notes.example/1',
    finishTask: true,
    version: 4,
  });
});

const tested = {
  id: id(1),
  cycle: 1,
  tester: { id: priya.id, name: priya.name },
  result: 'passed',
  notes: 'Asked for the report of another customer: 404.',
  evidenceUrl: 'https://notes.example/1',
  severity: 'critical',
  at: '2026-12-12T10:00:00.000Z',
  confirmation: null,
} satisfies FindingDetails['retests'][number];
const toConfirm = {
  severity: 'critical',
  status: 'retest',
  awaitsConfirmation: true,
  retests: [tested],
} satisfies Partial<FindingDetails>;
/** The page asks again after a change, so the answer to that has to change too. */
const renderChanging = (before: FindingDetails, after: FindingDetails, action: string) => {
  let shown = before;
  return renderFinding('manager', before, {
    [`GET ${address}`]: () => json(shown)(),
    [`POST ${address}/${action}`]: () => {
      shown = after;
      return json(after)();
    },
  });
};

test('the way back leads to the filters that the list was left with', async () => {
  const Left = () => {
    useKeepList('/o/halden/findings', '?severity=high');
    return null;
  };
  render(<Left />);
  cleanup();
  renderFinding('manager', finding(6));
  const back = await screen.findByRole('link', { name: 'All findings' });
  expect(back.getAttribute('href')).toBe('/o/halden/findings?severity=high');
  forgetLists();
  expect(lastList('/o/halden/findings')).toBe('/o/halden/findings');
});

test('a finding that was critical says that it still needs the second person', async () => {
  const shown = finding(6, {
    severity: 'low',
    status: 'retest',
    needsSecondPerson: true,
    may: { retest: true },
  });
  renderFinding('manager', shown);
  fireEvent.click(await screen.findByRole('button', { name: 'Record a retest' }));
  await screen.findByText(/It was critical, so it still needs this second person\./);
});

test('a passed retest of a critical finding asks for a second person', async () => {
  renderChanging(
    finding(6, { severity: 'critical', status: 'retest', may: { retest: true } }),
    finding(6, toConfirm),
    'retests',
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Record a retest' }));
  screen.getByText(/An admin or manager then confirms it/);
  fireEvent.click(screen.getByRole('radio', { name: /^Passed/ }));
  type('What did you test?', 'Asked for the report of another customer.');
  type('Link to the evidence', 'https://notes.example/1');
  press('Record the retest');
  await screen.findByText('SD-6 passed its retest. A second person is asked to confirm it.');
  screen.getByText(/^It passed its retest\. An admin or manager who had no part/);
  expect(screen.queryByRole('button', { name: 'Review the fix' })).toBeNull();
});

test('the second person sees what was tested, and confirms it', async () => {
  const closed = {
    ...toConfirm,
    status: 'closed',
    awaitsConfirmation: false,
    retests: [
      {
        ...tested,
        confirmation: {
          by: { id: mara.id, name: mara.name },
          confirmed: true,
          notes: 'Read the log.',
          at: '2026-12-13T10:00:00.000Z',
        },
      },
    ],
  } satisfies Partial<FindingDetails>;
  const { requests } = renderChanging(
    finding(6, { ...toConfirm, may: { confirm: true, finishTask: true } }),
    finding(6, closed),
    'confirmation',
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Review the fix' }));
  const dialog = within(screen.getByRole('dialog'));
  dialog.getByText('What Priya Nair tested');
  dialog.getByText(tested.notes);
  dialog.getByRole('link', { name: /notes\.example/ });
  press('Record the decision');
  await screen.findByText('Choose one of the two.');
  fireEvent.click(screen.getByRole('radio', { name: /^Confirm/ }));
  press('Confirm and close');
  await screen.findByText('SD-6 is confirmed and closed.');
  expect(sent(requests)).toEqual([{ confirmed: true, notes: '', finishTask: true, version: 4 }]);
  screen.getByText('Fixed. Priya Nair retested it. Mara Lindqvist confirmed it.');
  screen.getByText('Confirmed by a second person');
  screen.getByText('Read the log.');
});

test('sending a fix back needs to say what is missing, and leaves the task alone', async () => {
  const { requests } = renderFinding(
    'manager',
    finding(6, { ...toConfirm, may: { confirm: true, finishTask: true } }),
    { [`POST ${address}/confirmation`]: json(finding(6, { status: 'in_progress' })) },
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Review the fix' }));
  fireEvent.click(screen.getByRole('radio', { name: /^Send back/ }));
  expect(screen.queryByRole('checkbox')).toBeNull();
  press('Send it back');
  await screen.findByText('Say what is missing, in a few words.');
  type('What is missing?', 'The export still shows it.');
  press('Send it back');
  await screen.findByText('SD-6 goes back to work.');
  expect(sent(requests)).toEqual([
    { confirmed: false, notes: 'The export still shows it.', finishTask: false, version: 4 },
  ]);
});

test('a failed retest never finishes the task', async () => {
  const { requests } = renderFinding(
    'manager',
    finding(6, { status: 'retest', may: { retest: true, finishTask: true } }),
    { [`POST ${address}/retests`]: json(finding(6, { status: 'in_progress' })) },
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Record a retest' }));
  fireEvent.click(screen.getByRole('radio', { name: /^Failed/ }));
  expect(screen.queryByRole('checkbox')).toBeNull();
  type('What did you test?', 'The other report still opens.');
  press('Record the retest');
  await screen.findByText('SD-6 goes back to work.');
  expect(sent(requests)[0]).toMatchObject({
    result: 'failed',
    finishTask: false,
    evidenceUrl: null,
  });
});

test('a later due date or a lower severity asks for a reason, and nothing else does', async () => {
  const { requests } = renderFinding(
    'manager',
    finding(6, { may: { edit: true, relax: true, lower: true } }),
    {
      [`PATCH ${address}`]: json(finding(6, { dueOn: '2027-01-20', version: 5 })),
    },
  );
  await screen.findByRole('heading', { level: 1, name: 'Finding 6' });
  pick('Actions for SD-6', 'Edit the finding');
  await screen.findByLabelText('Due date');
  type('Due date', '2026-12-01');
  type('Severity', 'critical');
  expect(screen.queryByLabelText('Reason')).toBeNull();
  type('Severity', 'high');
  type('Due date', '2027-01-20');
  type('Reason', 'The supplier ships in January.');
  press('Save the finding');
  await screen.findByText('Finding saved.');
  expect(sent(requests, 'PATCH')[0]).toMatchObject({
    dueOn: '2027-01-20',
    severity: 'high',
    reason: 'The supplier ships in January.',
    version: 4,
  });
});

test('someone who owned it is told that another person has to relax it', async () => {
  renderFinding('manager', finding(6, { may: { edit: true } }));
  await screen.findByRole('heading', { level: 1, name: 'Finding 6' });
  pick('Actions for SD-6', 'Edit the finding');
  await screen.findByLabelText('Due date');
  type('Severity', 'low');
  screen.getByText(/^You owned this finding, so someone else has to lower its severity/);
  expect(screen.queryByLabelText('Reason')).toBeNull();
});

test('a manager is told that only an admin lowers a critical finding', async () => {
  renderFinding(
    'manager',
    finding(6, { severity: 'critical', may: { edit: true, relax: true, lower: false } }),
  );
  await screen.findByRole('heading', { level: 1, name: 'Finding 6' });
  pick('Actions for SD-6', 'Edit the finding');
  await screen.findByLabelText('Due date');
  type('Severity', 'medium');
  screen.getByText('Only an admin can lower a finding from Critical.');
  expect(screen.queryByLabelText('Reason')).toBeNull();
  type('Severity', 'critical');
  type('Due date', '2099-01-20');
  screen.getByLabelText('Reason');
});

const projects = {
  'GET /orgs/halden/projects?status=active': () => {
    const { id, slug, name, summary, lead, status, endsOn, health, findings, tasks, version } =
      project();
    const listed = { id, slug, name, summary, lead, status, endsOn, health };
    return json({ projects: [{ ...listed, findings, tasks, version }], next: null })();
  },
  'GET /orgs/halden/projects/portal': json(project()),
};

test('planning starts with what the finding knows, and warns about a late end', async () => {
  const { requests } = renderFinding(
    'manager',
    finding(6, { ...unplanned, dueOn: '2099-01-10', may: { plan: true } }),
    { ...projects, [`POST ${address}/plan`]: json(finding(6, { version: 5 })) },
  );
  await screen.findByText(/^Nobody works on this yet\./);
  press('Plan the fix');
  expect((await screen.findByLabelText<HTMLInputElement>('Title')).value).toBe('Finding 6');
  await screen.findByRole('option', { name: 'Mara Lindqvist' });
  expect(screen.getByLabelText<HTMLSelectElement>('Owner').value).toBe(jun.id);
  expect(screen.getByLabelText<HTMLInputElement>('End date').value).toBe('2099-01-10');
  type('End date', '2099-01-15');
  screen.getByText(/^The finding is due before that, on 10 Jan 2099\.$/);
  type('Owner', mara.id);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Plan the fix' }));
  await screen.findByText('The fix of SD-6 is planned.');
  expect(sent(requests)[0]).toMatchObject({
    project: 'portal',
    title: 'Finding 6',
    ownerId: mara.id,
    priority: 'high',
    endsOn: '2099-01-15',
    version: 4,
  });
});

test('a critical finding can move to another task, but not out of its task', async () => {
  renderFinding('manager', finding(6, { severity: 'critical', may: { plan: true } }), {
    ...projects,
    'GET /orgs/halden/tasks?project=portal&unfinished=true&limit=100': json({
      tasks: [],
      next: null,
    }),
  });
  await screen.findByRole('heading', { level: 1, name: 'Finding 6' });
  pick('Actions for SD-6', 'Change the plan');
  await screen.findByText('This project has no other unfinished task.');
  expect(screen.queryByRole('radio')).toBeNull();
  press('Move the fix');
  await screen.findByText('Choose a task.');
});

test('a task of the project shown before is never sent', async () => {
  const answer = await projects['GET /orgs/halden/projects?status=active']().json();
  const [first] = answer.projects as [object];
  const both = [first, { ...first, id: id(101), slug: 'other', name: 'Other project' }];
  const { requests } = renderFinding('manager', finding(6, { ...unplanned, may: { plan: true } }), {
    ...projects,
    'GET /orgs/halden/projects?status=active': json({ projects: both, next: null }),
    'GET /orgs/halden/projects/other': json(project({ slug: 'other', name: 'Other project' })),
    'GET /orgs/halden/tasks?project=portal&unfinished=true&limit=100': json({
      tasks: [listedTask(1)],
      next: null,
    }),
    'GET /orgs/halden/tasks?project=other&unfinished=true&limit=100': json({
      tasks: [listedTask(2)],
      next: null,
    }),
  });
  await screen.findByText(/^Nobody works on this yet\./);
  press('Plan the fix');
  fireEvent.click(await screen.findByRole('radio', { name: /^A task that exists/ }));
  await screen.findByRole('option', { name: /^Task 1,/ });
  type('Task', listedTask(1).id);
  type('Project', 'other');
  await screen.findByRole('option', { name: /^Task 2,/ });
  expect(screen.getByLabelText<HTMLSelectElement>('Task').value).toBe('');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Plan the fix' }));
  await screen.findByText('Choose a task.');
  expect(sent(requests)).toEqual([]);
});

test('planning asks for an owner in plain words when nobody in the project is chosen', async () => {
  const { requests } = renderFinding(
    'manager',
    finding(6, { ...unplanned, owner: { ...jun, id: id(99) }, may: { plan: true } }),
    projects,
  );
  await screen.findByText(/^Nobody works on this yet\./);
  press('Plan the fix');
  await screen.findByRole('option', { name: 'Choose someone' });
  const send = within(screen.getByRole('dialog')).getByRole('button', { name: 'Plan the fix' });
  fireEvent.click(send);
  await screen.findByText('Choose who fixes it.');
  expect(screen.queryByText(/uuid/i)).toBeNull();
  expect(sent(requests)).toEqual([]);
});

test('the owner waits for the people of the project, and nothing is sent before', async () => {
  let arrive: () => void = () => undefined;
  const people = new Promise<void>((resolve) => (arrive = resolve));
  let works = false;
  const { requests } = renderFinding('manager', finding(6, { ...unplanned, may: { plan: true } }), {
    ...projects,
    'GET /orgs/halden/projects/portal': async () => {
      await people;
      return works ? json(project())() : failure(400, 'INVALID', 'Not now.')();
    },
    [`POST ${address}/plan`]: json(finding(6, { version: 5 })),
  });
  await screen.findByText(/^Nobody works on this yet\./);
  press('Plan the fix');
  const owner = await screen.findByLabelText<HTMLSelectElement>('Owner');
  const send = within(screen.getByRole('dialog')).getByRole('button', { name: 'Plan the fix' });
  expect([owner.disabled, owner.selectedOptions[0]?.text]).toEqual([true, 'Loading']);
  expect(send.getAttribute('aria-disabled')).toBe('true');
  const title = screen.getByLabelText('Title');
  title.focus();

  arrive();
  await screen.findByText('Not now.');
  fireEvent.submit(title.closest('form')!);
  works = true;
  press('Try again');
  await screen.findByRole('option', { name: 'Mara Lindqvist' });
  // The same field as before, so whoever is in it stays there.
  expect(screen.getByLabelText('Owner')).toBe(owner);
  expect([owner.disabled, owner.value]).toEqual([false, jun.id]);
  expect(sent(requests)).toEqual([]);
  fireEvent.click(send);
  await screen.findByText('The fix of SD-6 is planned.');
  expect(sent(requests)[0]).toMatchObject({ ownerId: jun.id });
});

test('no choice of any form is called by its technical name', () => {
  const asks = (schema: z.ZodType, field: string) =>
    schema.safeParse({ [field]: '' }).error?.issues.find(({ path }) => path[0] === field)?.message;
  expect(asks(contracts.findings.create.body, 'systemId')).toBe('Choose a system.');
  expect(asks(contracts.findings.create.body, 'ownerId')).toBe('Choose who fixes it.');
  expect(asks(contracts.findings.update.body, 'ownerId')).toBe('Choose who fixes it.');
  expect(asks(contracts.findings.link.body, 'taskId')).toBe('Choose a task.');
  expect(asks(contracts.tasks.create.body, 'ownerId')).toBe('Choose an owner.');
  expect(asks(contracts.tasks.update.body, 'ownerId')).toBe('Choose an owner.');
  expect(asks(contracts.projects.create.body, 'leadId')).toBe('Choose a lead.');
  expect(asks(contracts.projects.update.body, 'leadId')).toBe('Choose a lead.');
  // As strict as before: only an id is one.
  for (const wrong of ['', 'x', null, undefined, 7, `${jun.id}0`])
    expect(contracts.Id.safeParse(wrong).error?.issues[0]?.message).toBe(
      'Choose one from the list.',
    );
  expect(contracts.Id.parse(jun.id.toUpperCase())).toBe(jun.id);
});

test('planning says when it cannot load, and can try again', async () => {
  let works = false;
  const { requests } = renderFinding('manager', finding(6, { ...unplanned, may: { plan: true } }), {
    ...projects,
    'GET /orgs/halden': () =>
      works ? signedIn('manager')['GET /orgs/halden']!() : failure(400, 'INVALID', 'Not now.')(),
  });
  await screen.findByText(/^Nobody works on this yet\./);
  press('Plan the fix');
  await screen.findByText('Not now.');
  works = true;
  press('Try again');
  await screen.findByLabelText('Title');
  expect(sent(requests)).toEqual([]);
});

test('taking a finding out of its task needs nothing but a reason', async () => {
  const { requests } = renderFinding('manager', finding(6, { may: { plan: true } }), {
    ...projects,
    'GET /orgs/halden/tasks?project=portal&unfinished=true&limit=100': json({
      tasks: [],
      next: null,
    }),
    [`POST ${address}/task`]: json(finding(6, { ...unplanned, version: 5 })),
  });
  await screen.findByRole('heading', { level: 1, name: 'Finding 6' });
  pick('Actions for SD-6', 'Change the plan');
  fireEvent.click(await screen.findByRole('radio', { name: /^Take it out of its task/ }));
  type('Reason', 'The project was cancelled.');
  press('Take it out');
  await screen.findByText('SD-6 has no task now.');
  expect(sent(requests)).toEqual([
    { taskId: null, reason: 'The project was cancelled.', version: 4 },
  ]);
});

test('closing without a fix sends only what belongs to the kind', async () => {
  const { requests } = renderFinding('manager', finding(6, { may: { closeWithoutFix: true } }), {
    [`POST ${address}/closure`]: json(finding(6, { status: 'closed', version: 5 })),
  });
  await screen.findByRole('heading', { level: 1, name: 'Finding 6' });
  pick('Actions for SD-6', 'Close without a fix');
  fireEvent.click(screen.getByRole('radio', { name: /^Accepted risk/ }));
  press('Close the finding');
  await screen.findByText('Choose a date.');
  type('Look at it again on', '2027-06-01');
  fireEvent.click(screen.getByRole('radio', { name: /^Duplicate/ }));
  type('Reason', 'Same problem as the other one.');
  press('Close the finding');
  await screen.findByText('Enter the number of a finding, such as SD-4821.');
  type('Number of the other finding', 'SD-3');
  press('Close the finding');
  await screen.findByText('SD-6 is closed without a fix.');
  expect(sent(requests)).toEqual([
    { kind: 'duplicate', duplicateOf: 3, reason: 'Same problem as the other one.', version: 4 },
  ]);
});

test('retests, decisions and evidence stay on record, and hidden ones say so', async () => {
  const at = '2026-12-12T10:00:00.000Z';
  const person = { id: priya.id, name: priya.name };
  const shown = finding(6, {
    cycle: 2,
    retests: [
      {
        id: id(1),
        cycle: 1,
        tester: person,
        result: 'passed',
        notes: 'It looked fine.',
        evidenceUrl: null,
        severity: 'high',
        at,
        confirmation: null,
      },
    ],
    evidence: null,
  });
  renderFinding('member', shown);
  await screen.findByText('Retest passed');
  screen.getByText(/^Tested by Priya Nair, .*, before it was reopened$/);
  screen.getByText("You can't see its evidence.");
  screen.getByText(/^Only people who take part in the assessment/);
});

test('an evidence link opens outside, without telling the other site where it was', async () => {
  const piece = {
    id: id(5),
    label: 'Screenshot',
    url: 'https://notes.example/1',
    note: '<b>kept</b>',
    addedBy: { id: mara.id, name: mara.name },
    at: '2026-12-12T10:00:00.000Z',
    removable: true,
  };
  const { requests } = renderFinding(
    'manager',
    finding(6, { evidence: [piece], may: { addEvidence: true } }),
    { [`DELETE ${address}/evidence/${id(5)}`]: empty },
  );
  const link = await screen.findByRole('link', { name: /notes\.example/ });
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  expect(link.getAttribute('target')).toBe('_blank');
  // Text stays text.
  screen.getByText('<b>kept</b>');
  press('Remove Screenshot');
  press('Remove it');
  fireEvent.click(screen.getByRole('button', { name: 'Press again: Remove it' }));
  await screen.findByText('Evidence removed.');
  expect(requests.some(({ route }) => route.startsWith('DELETE'))).toBe(true);
});

test('a finding that is not there, or not mine to see, is the normal not-found page', async () => {
  renderFinding('member', finding(6), { [`GET ${address}`]: failure(404, 'NOT_FOUND', 'x') });
  await screen.findByRole('heading', { name: "We couldn't find this page" });
});
