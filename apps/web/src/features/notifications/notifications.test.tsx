import type { Notification, TaskDetails } from '@sentineldesk/contracts';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { empty, failure, json, renderPage } from '@/test/render';
import { goTo, id, listedFinding, listedTask, signedIn, task, useAddress } from '@/test/work';
import { OrganizationGate } from '@/lib/organization';
import { Shell } from '../shell/shell';
import { notificationWords } from './notification-words';
import { Notifications } from './notifications';

vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden' }),
  usePathname: () => '/o/halden/notifications',
  useSearchParams: () => useAddress(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
beforeEach(() => goTo('/'));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const notification = (n: number, more: Partial<Notification> = {}): Notification => ({
  id: id(400 + n),
  kind: 'assigned',
  at: '2026-12-24T10:00:00.000Z',
  read: false,
  archived: false,
  actor: 'Mara Lindqvist',
  task: listedTask(n),
  finding: null,
  ...more,
});

const listRoute = 'GET /orgs/halden/notifications';
const countRoute = 'GET /orgs/halden/notifications/unread';
const list = (notifications: Notification[], next: string | null = null) =>
  json({ notifications, next });
const counted = (unread: number, newest: Notification | null = null) =>
  json({ unread, newest: newest && { id: newest.id, at: newest.at } });
/** The page inside the real frame, because the bell and the list have to agree. */
const render = (answers: Parameters<typeof renderPage>[1]) =>
  renderPage(
    <Shell>
      <OrganizationGate>
        <Notifications />
      </OrganizationGate>
    </Shell>,
    { ...signedIn('member'), ...answers },
  );
/** One in the sidebar and one in the bar on phones. Styles decide which of them shows. */
const bells = () =>
  screen.getAllByRole('link', { name: /^Notifications/ }).map((bell) => bell.ariaLabel);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

test('a reminder never calls a task late that is not late now', () => {
  const words = (kind: Notification['kind'], more: Partial<TaskDetails> = {}) =>
    notificationWords(
      { kind, actor: null, task: listedTask(1, more), finding: null },
      '2026-12-18',
    );
  expect(words('due_soon')).toBe('Ends soon');
  expect(words('due_soon', { late: true })).toBe('Late');
  expect(words('due_soon', { endsOn: '2026-12-21' })).toBe('Reminder: no longer ending soon');
  expect(words('late', { late: true })).toBe('Late');
  expect(words('late', { status: 'done' })).toBe('Reminder: this task is done now');
  expect(words('late', { endsOn: '2027-01-20' })).toBe('Reminder: no longer late');
  const ended = { slug: 'portal', name: 'Portal', status: 'completed' } as const;
  expect(words('late', { project: ended })).toBe('Reminder: this project has ended');
  // The time zone is not loaded yet, or could not be.
  expect(notificationWords(notification(1, { kind: 'due_soon' }), undefined)).toBe('Reminder');
  expect(words('comment')).toBe('Someone commented');
});

test('a reminder about a finding speaks about it as it is now', () => {
  const words = (
    kind: 'finding_due_soon' | 'finding_overdue',
    more: Parameters<typeof listedFinding>[1],
    today: string | undefined = '2026-12-18',
  ) => notificationWords({ kind, actor: null, task: null, finding: listedFinding(6, more) }, today);
  expect(words('finding_due_soon', { dueOn: '2026-12-21' })).toBe('Due soon');
  expect(words('finding_due_soon', { dueOn: '2026-12-17', overdue: true })).toBe('Overdue');
  expect(words('finding_due_soon', { dueOn: '2026-12-22' })).toBe('Reminder: no longer due soon');
  expect(words('finding_overdue', { dueOn: '2026-12-17', overdue: true })).toBe('Overdue');
  expect(words('finding_overdue', { status: 'closed' })).toBe(
    'Reminder: this finding is closed now',
  );
  expect(words('finding_overdue', { dueOn: '2027-01-20' })).toBe('Reminder: no longer overdue');
});

test('a finding is told by its number, and a retest that is over is not asked for', async () => {
  const about = (kind: Notification['kind'], more: Parameters<typeof listedFinding>[1] = {}) =>
    notification(1, { kind, task: null, finding: listedFinding(6, more) });
  const words = (...of: Parameters<typeof about>) => notificationWords(about(...of), '2026-12-18');
  expect(words('retest_wanted', { status: 'retest' })).toBe('Mara Lindqvist asks for a retest');
  expect(words('retest_wanted', { status: 'closed' })).toMatch(/no longer waits for one$/);
  expect(words('retest_failed')).toBe('Mara Lindqvist retested the fix: it failed');
  expect(words('confirmation_wanted', { status: 'retest', awaitsConfirmation: true })).toBe(
    'Mara Lindqvist retested a critical fix: please confirm it',
  );
  expect(words('confirmation_wanted', { status: 'closed' })).toMatch(/no longer waits for that$/);
  expect(words('fix_sent_back')).toBe('Mara Lindqvist did not confirm the fix');
  render({ [listRoute]: list([about('finding_assigned')]), [countRoute]: counted(1) });
  const link = await screen.findByRole('link', { name: 'Finding 6' });
  expect(link.getAttribute('href')).toBe('/o/halden/findings/6');
  screen.getByText('Mara Lindqvist gave this finding to you');
  screen.getByText(/^SD-6, High, due/);
});

test('the list says who and what, shows more, and the bell says how many', async () => {
  render({
    [listRoute]: list(
      [
        notification(1),
        notification(2, { kind: 'comment', read: true }),
        notification(3, { kind: 'late', actor: null, task: listedTask(3, { status: 'done' }) }),
      ],
      'two',
    ),
    [`${listRoute}?cursor=two`]: list([notification(4)]),
    [countRoute]: counted(3),
  });
  await screen.findByText('Mara Lindqvist assigned this to you');
  screen.getByText('Mara Lindqvist commented');
  screen.getByText('Reminder: this task is done now');
  expect(screen.queryByText('Late')).toBeNull();
  expect(screen.getAllByText('Unread.')).toHaveLength(2);
  expect(screen.getByRole('link', { name: 'Task 1' }).getAttribute('href')).toBe(
    `/o/halden/tasks/${task(1).id}`,
  );
  await waitFor(() =>
    expect(bells()).toEqual(['Notifications, 3 unread', 'Notifications, 3 unread']),
  );
  press('Show older notifications');
  await screen.findByRole('link', { name: 'Task 4' });
});

test('opening one marks it as read, in the list and on the bell at once', async () => {
  const { requests } = render({
    [listRoute]: list([notification(1), notification(2)]),
    [countRoute]: counted(2),
    // Never answered: the page does not wait for it.
    [`POST /orgs/halden/notifications/${id(401)}/read`]: () => new Promise<Response>(() => {}),
  });
  await screen.findByRole('link', { name: 'Task 1' });
  await waitFor(() => expect(bells()[0]).toBe('Notifications, 2 unread'));
  // jsdom cannot follow links.
  const link = screen.getByRole('link', { name: 'Task 1' });
  link.addEventListener('click', (event) => event.preventDefault());
  fireEvent.click(link);
  await waitFor(() => expect(bells()[0]).toBe('Notifications, 1 unread'));
  expect(screen.getAllByText('Unread.')).toHaveLength(1);
  expect(requests.some(({ route }) => route.endsWith(`${id(401)}/read`))).toBe(true);
});

test('marking all as read sends the newest one shown and empties the unread list', async () => {
  goTo('/?show=unread');
  let read = false;
  const { requests } = render({
    [`${listRoute}?unread=true`]: () => list(read ? [] : [notification(2), notification(1)])(),
    [countRoute]: () => counted(read ? 0 : 2)(),
    'POST /orgs/halden/notifications/read': () => {
      read = true;
      return empty();
    },
  });
  await screen.findByRole('link', { name: 'Task 2' });
  press('Mark all as read');
  await screen.findByText('Nothing is unread');
  expect(bells()).toEqual(['Notifications', 'Notifications']);
  expect(requests.find(({ body }) => body)?.body).toEqual({ upTo: id(402) });
  expect(screen.queryByRole('button', { name: 'Mark all as read' })).toBeNull();
});

test('when marking all fails, everything stays unread and the reason is shown', async () => {
  render({
    [listRoute]: list([notification(1)]),
    [countRoute]: counted(1),
    'POST /orgs/halden/notifications/read': failure(429, 'SLOW', 'Wait a moment.'),
  });
  await screen.findByRole('link', { name: 'Task 1' });
  press('Mark all as read');
  await screen.findByText('Wait a moment.');
  screen.getByText('Unread.');
  screen.getByRole('button', { name: 'Mark all as read' });
});

test('no notifications says what will come here', async () => {
  render({ [listRoute]: list([]), [countRoute]: counted(0) });
  await screen.findByRole('heading', { name: 'No notifications' });
  expect(screen.queryByRole('button', { name: 'Mark all as read' })).toBeNull();
});

test('a number that cannot be loaded stays quiet, and a list that cannot says so', async () => {
  const { requests, leave } = render({
    [listRoute]: failure(403, 'NO', 'x'),
    [countRoute]: failure(500, 'OOPS', 'x'),
  });
  await screen.findByText("Your role doesn't include this");
  expect(screen.getAllByRole('alert').filter((alert) => alert.textContent)).toHaveLength(1);
  expect(bells()).toEqual(['Notifications', 'Notifications']);
  expect(leave).not.toHaveBeenCalled();
  // No quick second try either: the next minute is soon enough.
  const asked = () => requests.filter(({ route }) => route === countRoute).length;
  const before = asked();
  await act(() => new Promise((done) => setTimeout(done, 1200)));
  expect(asked()).toBe(before);
});

test('only the number is asked for every minute, and only while the tab is visible', async () => {
  vi.useFakeTimers();
  let unread = 1;
  const { requests } = render({
    [listRoute]: list([notification(1)]),
    [countRoute]: () => counted(unread)(),
  });
  const pass = (time: number) => act(() => vi.advanceTimersByTimeAsync(time));
  await pass(1000);
  expect(bells()[0]).toBe('Notifications, 1 unread');

  requests.length = 0;
  unread = 120;
  await pass(180_000);
  expect(requests.map(({ route }) => route)).toEqual([countRoute, countRoute, countRoute]);
  expect(bells()[0]).toBe('Notifications, 120 unread');
  expect(screen.getAllByText('99+')).toHaveLength(2);

  const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  window.dispatchEvent(new Event('visibilitychange'));
  requests.length = 0;
  await pass(600_000);
  expect(requests).toEqual([]);
  visible.mockRestore();
});

test('new ones are offered while the list is open, and shown when I ask', async () => {
  const [old, later] = [notification(1), notification(2, { at: '2026-12-24T10:05:00.000Z' })];
  let arrived = false;
  const { client, requests } = render({
    [listRoute]: () => list(arrived ? [later, old] : [old])(),
    [countRoute]: () => (arrived ? counted(2, later) : counted(1, old))(),
  });
  await screen.findByRole('link', { name: 'Task 1' });
  await waitFor(() => expect(bells()[0]).toBe('Notifications, 1 unread'));
  expect(screen.queryByRole('button', { name: 'Show new notifications' })).toBeNull();

  arrived = true;
  const asked = () => requests.filter(({ route }) => route === listRoute).length;
  const before = asked();
  await act(() =>
    client.invalidateQueries({ queryKey: ['organization', 'halden', 'notifications', 'unread'] }),
  );
  await screen.findByText('There are new notifications.');
  // Only offered: rows that move by themselves are easy to click by mistake, and asking for the
  // list on a timer would keep a forgotten session open.
  expect(screen.queryByRole('link', { name: 'Task 2' })).toBeNull();
  expect(asked()).toBe(before);
  press('Show new notifications');
  await screen.findByRole('link', { name: 'Task 2' });
  expect(screen.queryByRole('button', { name: 'Show new notifications' })).toBeNull();
  expect(document.activeElement?.contains(screen.getByRole('link', { name: 'Task 2' }))).toBe(true);
});

test('the first one can arrive on an empty page', async () => {
  render({ [listRoute]: list([]), [countRoute]: counted(1, notification(1)) });
  await screen.findByRole('button', { name: 'Show new notifications' });
});

test('an older unread one is not called new', async () => {
  const older = notification(9, { at: '2026-12-01T10:00:00.000Z' });
  render({
    [listRoute]: list([notification(1, { read: true })], 'two'),
    [countRoute]: counted(1, older),
  });
  await waitFor(() => expect(bells()[0]).toBe('Notifications, 1 unread'));
  await screen.findByRole('link', { name: 'Task 1' });
  expect(screen.queryByRole('button', { name: 'Show new notifications' })).toBeNull();
});

/** jsdom has no layout, so the buttons behind a row get their width here. */
const swipe = (row: Element, by: number) => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(192);
  HTMLElement.prototype.setPointerCapture = () => {};
  const at = (x: number) => ({ pointerId: 1, button: 0, clientX: 300 + x, clientY: 50 });
  fireEvent.pointerDown(row, at(0));
  fireEvent.pointerMove(row, at(by / 2));
  fireEvent.pointerMove(row, at(by));
  fireEvent.pointerUp(row, at(by));
};
/** The library does not know that `inert` takes them away. */
const behind = () => screen.getAllByRole('button', { name: 'Archive' })[0]!;
const isOpen = () => behind().closest('[inert]') === null;

test('a row that is pushed aside offers its actions, and opens nothing by accident', async () => {
  const { requests } = render({
    [listRoute]: list([notification(1), notification(2)]),
    [countRoute]: counted(2),
    [`POST /orgs/halden/notifications/${id(401)}/archive`]: () => new Promise<Response>(() => {}),
  });
  const link = await screen.findByRole('link', { name: 'Task 1' });
  const left = vi.fn((event: Event) => event.preventDefault());
  link.addEventListener('click', left);
  // Too short: it goes back.
  swipe(link, -30);
  fireEvent.click(link);
  expect(isOpen()).toBe(false);
  swipe(link, -120);
  fireEvent.click(link);
  expect(isOpen()).toBe(true);
  // Pressing the row puts it back, and only the next press opens it.
  fireEvent.pointerDown(link, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(link, { pointerId: 1, button: 0 });
  fireEvent.click(link);
  expect(isOpen()).toBe(false);
  expect(left).not.toHaveBeenCalled();
  expect(requests.some(({ route }) => route.startsWith('POST'))).toBe(false);

  swipe(link, -120);
  fireEvent.click(behind());
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Task 1' })).toBeNull());
  await waitFor(() => expect(bells()[0]).toBe('Notifications, 1 unread'));
  expect(requests.some(({ route }) => route.endsWith(`${id(401)}/archive`))).toBe(true);
});

test('the menu of a row does the same, and a refusal brings the row back', async () => {
  render({
    [listRoute]: list([notification(1, { read: true })]),
    [countRoute]: counted(0),
    [`POST /orgs/halden/notifications/${id(401)}/archive`]: failure(429, 'SLOW', 'Wait a moment.'),
  });
  fireEvent.keyDown(await screen.findByRole('button', { name: 'Actions for Task 1' }), {
    key: 'Enter',
  });
  screen.getByRole('menuitem', { name: 'Mark as unread' });
  fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
  await screen.findByText('Wait a moment.');
  await screen.findByRole('link', { name: 'Task 1' });
});

test('what was put away has its own list and can come back', async () => {
  goTo('/?show=archived');
  render({
    [`${listRoute}?archived=true`]: list([notification(1, { read: true, archived: true })]),
    [countRoute]: counted(1, notification(2)),
    [`POST /orgs/halden/notifications/${id(401)}/restore`]: () => new Promise<Response>(() => {}),
  });
  fireEvent.keyDown(await screen.findByRole('button', { name: 'Actions for Task 1' }), {
    key: 'Enter',
  });
  expect(screen.queryByRole('button', { name: 'Mark all as read' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Show new notifications' })).toBeNull();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Move back' }));
  await screen.findByText('Nothing is archived');
});
