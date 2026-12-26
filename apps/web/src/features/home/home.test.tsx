import { Project, type FindingTrend, type Home, type Role } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { failure, json, renderPage } from '@/test/render';
import { id, listedFinding, listedTask, mara, project, signedIn, unplanned } from '@/test/work';
import { OrganizationGate } from '@/lib/organization';
import { BottomBar } from '../shell/navigation';
import { readFilters, toQuery } from '../tasks/filters';
import { dayFrom, dayNumber } from '@/lib/days';
import { scaleOf } from './date-gap';
import { HomePage } from './home-page';

let path = '/o/halden';
vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden' }),
  usePathname: () => path,
}));
afterEach(cleanup);

const late = listedTask(1, { late: true, owner: mara });
const lateItem = { why: 'late', task: late, finding: null } as const;
const home = (more: Partial<Home> = {}): Home => ({
  mine: { unfinished: 7, late: 1, dueSoon: 2 },
  projects: null,
  people: null,
  progress: [],
  recent: [],
  findings: { critical: 1, high: 4, medium: 0, low: 2 },
  attention: { total: 1, items: [lateItem] },
  conflicts: { total: 0, findings: [] },
  next: [listedTask(2)],
  ...more,
});
const projects = {
  active: 4,
  blocked: 1,
  atRisk: 3,
  tasks: { unfinished: 23, late: 12, dueSoon: 5 },
};
const people = { active: 9, suspended: 1, openInvitations: 6 };

/** The last weeks up to 21 December 2026, from what was opened and closed in each. */
const trend = (weeks: [opened: number, closed: number][], more: Partial<FindingTrend> = {}) =>
  json({
    open: 7,
    weeks: weeks.map(([opened, closed], i) => ({
      startsOn: dayFrom(dayNumber('2026-12-21') - 7 * (weeks.length - 1 - i)),
      opened,
      closed,
    })),
    closing: { count: 0, medianDays: null },
    ...more,
  });

const render = (role: Role, answer: () => Response, weeks = trend([[0, 0]])) =>
  renderPage(
    <OrganizationGate>
      <HomePage />
    </OrganizationGate>,
    {
      ...signedIn(role),
      'GET /orgs/halden/home': answer,
      'GET /orgs/halden/findings/trend': weeks,
    },
  );
/** Every number on the page, with where it leads. */
const numbers = () =>
  ['Active projects', 'Your tasks', 'Open findings', 'People'].flatMap((name) => {
    const group = screen.queryByRole('region', { name });
    if (!group) return [];
    return within(group)
      .getAllByRole('listitem')
      .filter((item) => /^\d/.test(item.textContent))
      .map((item) => [
        item.textContent,
        within(item).queryByRole('link')?.getAttribute('href') ?? null,
      ]);
  });

test('a member sees their own work, and each number leads to its list', async () => {
  render('member', json(home()));
  await screen.findByRole('heading', { level: 1, name: 'Needs attention today' });
  await screen.findByText('Your late tasks, and the findings that you can see');
  const row = within(await screen.findByRole('list', { name: 'Needs attention today' }));
  expect(row.getByRole('link', { name: 'Task 1' }).getAttribute('href')).toBe(
    `/o/halden/tasks/${late.id}`,
  );
  row.getByText(/^Customer portal, owned by Mara Lindqvist, ended 20 Dec/);
  row.getByText('Late task');
  within(screen.getByRole('list', { name: 'Your next tasks' })).getByRole('link', {
    name: 'Task 2',
  });
  // The late ones are already the list above.
  expect(numbers()).toEqual([
    ['7 unfinished', '/o/halden/tasks'],
    ['2 ending soon', '/o/halden/tasks?dueSoon=true'],
    ['1 Critical', '/o/halden/findings?severity=critical'],
    ['4 High', '/o/halden/findings?severity=high'],
    ['0 Medium', '/o/halden/findings?severity=medium'],
    ['2 Low', '/o/halden/findings?severity=low'],
  ]);
});

test('a manager also sees the projects, and each number opens its list', async () => {
  render('manager', json(home({ projects, attention: { total: 12, items: [lateItem] } })));
  const all = await screen.findByRole('link', { name: 'All late tasks' });
  expect(all.getAttribute('href')).toBe('/o/halden/tasks?owner=everyone&late=true');
  screen.getByText('11 more.');
  expect(numbers()).toEqual([
    ['4 active projects', '/o/halden/projects'],
    ['1 blocked', '/o/halden/projects?status=blocked'],
    ['3 at risk', '/o/halden/projects?status=at-risk'],
    ['23 unfinished tasks', '/o/halden/tasks?owner=everyone'],
    ['5 tasks ending soon', '/o/halden/tasks?owner=everyone&dueSoon=true'],
    ['7 unfinished', '/o/halden/tasks'],
    ['1 late', '/o/halden/tasks?late=true'],
    ['2 ending soon', '/o/halden/tasks?dueSoon=true'],
    ['1 Critical', '/o/halden/findings?severity=critical'],
    ['4 High', '/o/halden/findings?severity=high'],
    ['0 Medium', '/o/halden/findings?severity=medium'],
    ['2 Low', '/o/halden/findings?severity=low'],
  ]);
});

test('the first alert shows everything it belongs to, and dates that do not fit say why', async () => {
  const short = { dueOn: '2026-12-15', daysShort: 5 };
  const critical = listedFinding(6, { severity: 'critical' });
  render(
    'manager',
    json(
      home({
        attention: {
          total: 3,
          items: [
            { why: 'critical', finding: critical },
            { why: 'late', task: late, finding: listedFinding(3) },
            { why: 'unplanned', finding: listedFinding(8, unplanned) },
          ],
        },
        conflicts: { total: 1, findings: [listedFinding(7, short)] },
      }),
    ),
  );
  const list = within(await screen.findByRole('list', { name: 'Needs attention today' }));
  list.getByText('Still open');
  const chain = within(list.getByRole('list', { name: 'Where it belongs' }));
  expect(chain.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/o/halden/projects/portal',
    `/o/halden/tasks/${id(201)}`,
    '/o/halden/findings/6',
  ]);
  chain.getByText('Billing API');
  list.getByRole('link', { name: 'It fixes SD-3, Finding 3' });
  list.getByText('Nobody has planned the fix');
  const conflicts = within(screen.getByRole('list', { name: "Dates that don't fit" }));
  conflicts.getByText(/^Due 15 Dec.*, but “Task 1” ends 20 Dec.*: 5 days too late$/);
});

test('a finding whose dates do not fit is on the page once', async () => {
  const both = listedFinding(7, { severity: 'critical', dueOn: '2026-12-15', daysShort: 5 });
  render(
    'manager',
    json(
      home({
        attention: { total: 1, items: [{ why: 'critical', finding: both }] },
        conflicts: { total: 1, findings: [both] },
      }),
    ),
  );
  await screen.findByText('Fix 5 days too late');
  expect(screen.queryByRole('heading', { name: "Dates that don't fit" })).toBeNull();
});

test('the boxes show how projects go and what changed, and each leads there', async () => {
  const event = {
    id: id(900),
    at: '2026-12-10T10:00:00.000Z',
    actor: 'Mara Lindqvist',
    actorNow: null,
    action: 'finding.fix_confirmed',
    changes: {},
    reason: null,
    record: { kind: 'finding', id: id(901), name: 'Finding 6', project: null, number: 6 },
  };
  const blocked = Project.strip().parse(
    project({
      health: 'blocked',
      tasks: { total: 4, done: 1, late: 0 },
      findings: { open: 1, critical: 1, conflicts: 0 },
    }),
  );
  render('manager', json(home({ projects, progress: [blocked], recent: [event] })));
  const going = within(await screen.findByRole('region', { name: 'Active projects' }));
  const link = going.getByRole('link', { name: /Customer portal/ });
  expect(link.getAttribute('href')).toBe('/o/halden/projects/portal');
  expect(link.textContent).toBe('Customer portal 1 of 4 tasks doneBlocked by 1 critical finding');
  const recent = within(screen.getByRole('region', { name: 'Recent changes' }));
  recent.getByText(/confirmed the fix, and the finding is closed/);
  expect(recent.getAllByRole('link').map((one) => one.getAttribute('href'))).toEqual([
    '/o/halden/audit',
    '/o/halden/findings/6',
  ]);
});

test('a critical finding that passed its retest asks for the second person', async () => {
  const finding = listedFinding(6, {
    severity: 'critical',
    status: 'retest',
    awaitsConfirmation: true,
  });
  render('manager', json(home({ attention: { total: 1, items: [{ why: 'critical', finding }] } })));
  await screen.findByText('Waits for a second person to confirm the fix');
});

test('the bars of dates share one scale and never leave it', () => {
  const planned = (dueOn: string, startsOn: string, endsOn: string) => {
    const one = listedFinding(1, { dueOn });
    return { ...one, task: { ...one.task!, startsOn, endsOn } };
  };
  const at = scaleOf(
    [
      planned('2026-12-15', '2026-11-01', '2026-12-20'),
      planned('2026-12-12', '2026-12-11', '2026-12-29'),
    ],
    '2026-12-10',
  );
  expect(at(dayNumber('2026-11-01'))).toBe(0);
  expect(at(dayNumber('2026-12-10'))).toBe(0);
  expect(at(dayNumber('2026-12-20'))).toBe(50);
  // To the end of the last day.
  expect(at(dayNumber('2026-12-29') + 1)).toBe(100);
});

test('an admin also sees the people', async () => {
  render('admin', json(home({ projects, people })));
  await screen.findByText(
    'Critical findings, late tasks and waiting retests in the whole organization',
  );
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

test('a day when nothing waits is calm', async () => {
  const none = { unfinished: 0, late: 0, dueSoon: 0 };
  render('member', json(home({ mine: none, attention: { total: 0, items: [] }, next: [] })));
  await screen.findByRole('heading', { name: 'Nothing needs attention' });
  screen.getByText('None of your tasks is late, and no critical finding or retest waits.');
  screen.getByText(/You have no unfinished tasks\./);
  expect(screen.queryByText('Late task')).toBeNull();
});

test('only late tasks left is not the same as nothing left', async () => {
  render('member', json(home({ next: [] })));
  await screen.findByText('All your unfinished tasks are late.');
});

test('an organization without active projects is led to the first step', async () => {
  const none = { unfinished: 0, late: 0, dueSoon: 0 };
  const start = { active: 0, blocked: 0, atRisk: 0, tasks: none };
  render(
    'admin',
    json(
      home({ mine: none, projects: start, people, attention: { total: 0, items: [] }, next: [] }),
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

describe('opened and closed', () => {
  const panel = async () =>
    within(await screen.findByRole('region', { name: 'Opened and closed' }));

  test('every week is in the table, the newest first, with what the chart cannot say', async () => {
    const weeks = trend(
      [
        [4, 0],
        [0, 1],
        [2, 0],
        [1, 3],
      ],
      { closing: { count: 4, medianDays: 6.4 } },
    );
    render('manager', json(home()), weeks);
    const trendPanel = await panel();
    await trendPanel.findByText('Findings you can see, in the last 4 weeks');
    const table = trendPanel.getByRole('table', {
      name: 'Findings opened and closed in each week',
      hidden: true,
    });
    expect([...table.querySelectorAll('tbody tr')].map((row) => row.textContent)).toEqual([
      '21 Dec, until today13',
      '14 Dec20',
      '7 Dec01',
      '30 Nov40',
    ]);
    const [open, days] = [...document.querySelectorAll('dl > div')];
    expect(open?.textContent).toBe('open now7');
    expect(days?.textContent).toBe('days to close, the median of 46');
    // Nothing is drawn for a week without any, and both kinds have one scale.
    const heights = [...document.querySelectorAll('g > svg')].map((half) =>
      [...half.querySelectorAll('rect')].map((bar) => Number(bar.getAttribute('height')) - 4),
    );
    expect(heights).toEqual([
      [56, 28, 14],
      [14, 42],
    ]);
  });

  test('pointing at a week says its numbers', async () => {
    const weeks: [number, number][] = [
      [4, 0],
      [0, 1],
      [2, 0],
      [1, 3],
    ];
    render('member', json(home()), trend(weeks));
    const trendPanel = await panel();
    await trendPanel.findByText('1 opened, 3 closed');
    const chart = document.querySelector('#trend')!.parentElement!.querySelector('svg:has(g)')!;
    fireEvent.pointerEnter(chart.querySelector('rect')!);
    trendPanel.getByText('4 opened, 0 closed');
    trendPanel.getByText(/^Week of 30 Nov/);
    trendPanel.getByText(/^None closed, too few/);
  });

  test('says so when it is too early, when nothing happened and when it fails', async () => {
    render('admin', json(home()), trend([[3, 1]]));
    await (await panel()).findByText(/^It is too early for a trend/);
    expect(screen.queryByRole('table', { hidden: true })).toBeNull();
    expect(document.querySelector('g > svg')).toBeNull();
    cleanup();

    render('admin', json(home()), trend(Array.from({ length: 12 }, () => [0, 0])));
    await (await panel()).findByText('None was opened or closed.');
    expect(document.querySelector('g > svg')).toBeNull();
    cleanup();

    render('admin', json(home()), failure(403, 'NOT_ALLOWED', 'You may not see this.'));
    const alert = within(await (await panel()).findByRole('alert'));
    alert.getByText(/You may not see this/);
    alert.getByRole('button', { name: 'Try again' });
    // The rest of the page does not depend on it.
    screen.getByRole('list', { name: 'Needs attention today' });
  });
});
