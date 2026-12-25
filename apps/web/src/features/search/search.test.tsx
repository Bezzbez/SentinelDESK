import type { Found } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { failure, json, renderPage } from '@/test/render';
import { id } from '@/test/work';
import type { MyOrganization } from '../shell/organization';
import { SearchButton } from './search-button';
import { SearchDialog } from './search-dialog';
import { useSearchKeys } from './shortcuts';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
beforeEach(() => {
  // jsdom does not lay anything out.
  Element.prototype.scrollIntoView = vi.fn();
  window.localStorage.clear();
  push.mockClear();
});
afterEach(cleanup);

const nothing: Found = {
  findings: { items: [], more: false },
  tasks: { items: [], more: false },
  projects: { items: [], more: false },
  assessments: { items: [], more: false },
  systems: { items: [], more: false },
  people: { items: [], more: false },
};
const finding = {
  number: 8555,
  title: 'Reports readable by others',
  severity: 'critical',
  status: 'retest',
  awaitsConfirmation: true,
} as const;
const some: Found = {
  ...nothing,
  findings: { items: [finding], more: false },
  tasks: {
    items: [
      {
        id: id(201),
        title: 'Scope the reports',
        status: 'in_progress',
        project: { slug: 'portal', name: 'Customer portal', status: 'active' },
      },
    ],
    more: false,
  },
  people: {
    items: [{ id: id(2), name: 'Rep Orter', role: 'member', status: 'suspended' }],
    more: false,
  },
};
const address = (text: string) => `GET /orgs/halden/search?${new URLSearchParams({ text })}`;

function Page({ role }: { role: MyOrganization['role'] }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement>(null);
  const search = (from: Element | null) => {
    opener.current = from as HTMLElement;
    setOpen(true);
  };
  useSearchKeys(() => search(document.activeElement));
  return (
    <>
      <SearchButton onSearch={search} />
      <input aria-label="Title" />
      <main id="content" tabIndex={-1} />
      {open && (
        <SearchDialog
          organization={{ name: 'Halden', slug: 'halden', role, membershipId: id(2) }}
          opener={opener}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
const start = (
  answers: Record<string, () => Response | Promise<Response>> = {},
  role: MyOrganization['role'] = 'manager',
) => renderPage(<Page role={role} />, answers);
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Search' }));
const field = () => screen.getByRole<HTMLInputElement>('combobox');
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const press = (key: string) => fireEvent.keyDown(field(), { key });
const options = () => screen.queryAllByRole('option');
const chosen = () =>
  options()
    .filter((option) => option.getAttribute('aria-selected') === 'true')
    .map((option) => {
      expect(field().getAttribute('aria-activedescendant')).toBe(option.id);
      return option.getAttribute('href');
    });
const isOpen = () => screen.queryByRole('dialog', { name: 'Search' }) !== null;

test('results come in groups, in words, and the arrow keys and Enter choose one', async () => {
  start({ [address('rep')]: json(some) });
  open();
  expect(field().getAttribute('aria-expanded')).toBe('false');
  type('  rep ');
  await screen.findByText('3 results');
  expect(
    screen
      .getAllByRole('group')
      .map((group) => [
        group.getAttribute('aria-labelledby') &&
          document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent,
        within(group).getByRole('option').textContent,
      ]),
  ).toEqual([
    ['Findings', 'SD-8555 Reports readable by others Critical, To confirm'],
    ['Tasks', 'Scope the reports In progress, Customer portal'],
    ['People', 'Rep Orter Member, suspended'],
  ]);
  expect(field().getAttribute('aria-expanded')).toBe('true');
  expect(field().getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);

  expect(chosen()).toEqual(['/o/halden/findings/8555']);
  press('ArrowDown');
  expect(chosen()).toEqual([`/o/halden/tasks/${id(201)}`]);
  press('ArrowUp');
  press('ArrowUp');
  expect(chosen()).toEqual(['/o/halden/people?search=Rep+Orter']);
  press('ArrowDown');
  press('ArrowDown');
  press('Enter');
  expect(push.mock.calls).toEqual([[`/o/halden/tasks/${id(201)}`]]);
  await waitFor(() => expect(isOpen()).toBe(false));
  // The new page is where they go on.
  expect(document.activeElement?.id).toBe('content');
});

test('Enter right after typing a number waits for its answer, and opens it', async () => {
  let answer = (_: Response) => {};
  const { requests } = start({
    [address('SD-8555')]: () => new Promise<Response>((resolve) => (answer = resolve)),
  });
  open();
  type('SD-8555');
  press('Enter');
  await screen.findByText('Searching');
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(push).not.toHaveBeenCalled();
  answer(json({ ...nothing, findings: { items: [finding], more: false } })());
  await waitFor(() => expect(push.mock.calls).toEqual([['/o/halden/findings/8555']]));
});

test('typing on sends only the last text, and a late answer to an older one is dropped', async () => {
  let late = (_: Response) => {};
  const { requests } = start({
    [address('rep')]: () => new Promise<Response>((resolve) => (late = resolve)),
    [address('report')]: json({
      ...nothing,
      projects: {
        items: [{ slug: 'reports', name: 'Reporting', status: 'archived' }],
        more: false,
      },
    }),
  });
  open();
  for (const text of ['r', 're', 'rep']) type(text);
  await waitFor(() => expect(requests).toHaveLength(1));
  type('repo');
  type('report');
  await screen.findByRole('option', { name: 'Reporting Archived' });
  expect(requests.map(({ route }) => route)).toEqual([address('rep'), address('report')]);
  late(json(some)());
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(options().map((option) => option.textContent)).toEqual(['Reporting Archived']);
});

test('nothing found, an error and too many results each have their words', async () => {
  let works = false;
  start({
    [address('zzz')]: json(nothing),
    [address('oops')]: () => (works ? json(some)() : failure(429, 'TOO_MANY', 'Wait a while.')()),
    [address('a')]: json({ ...some, tasks: { ...some.tasks, more: true } }),
  });
  open();
  type('zzz');
  await screen.findByText('Nothing found for “zzz”');
  expect(options()).toHaveLength(0);
  press('Enter');
  press('ArrowDown');
  expect(push).not.toHaveBeenCalled();

  type('oops');
  const alert = within(await screen.findByRole('alert'));
  alert.getByText('Wait a while.');
  works = true;
  fireEvent.click(alert.getByRole('button', { name: 'Try again' }));
  await screen.findByText('3 results');
  expect(screen.queryByRole('alert')).toBeNull();

  type('a');
  await screen.findByText('The first 3 results. Type more to find others.');
  type('');
  await waitFor(() => expect(options()).toHaveLength(0));
  expect(screen.getByRole('status', { hidden: false }).textContent).toBe('');
});

test('Escape closes it at once and gives the focus back, whatever was typed or ticked', async () => {
  start({ [address('rep')]: json(some) });
  screen.getByRole('button', { name: 'Search' }).focus();
  open();
  fireEvent.focusIn(field());
  type('rep');
  const box = screen.getByRole('checkbox', { name: 'The / key opens this too' });
  fireEvent.focusIn(box);
  fireEvent.click(box);
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  await waitFor(() => expect(isOpen()).toBe(false));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search' }));
});

test('Ctrl+K opens it everywhere, and "/" only outside of fields and as long as it is wanted', async () => {
  start();
  const title = screen.getByLabelText('Title');
  const keys = async (init: KeyboardEventInit, on: Element = document.body) => {
    // false: the page used the key, and the browser does nothing with it.
    const left = fireEvent.keyDown(on, init);
    const opened = isOpen();
    if (opened) {
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(isOpen()).toBe(false));
    }
    expect(left).toBe(!opened);
    return opened;
  };
  expect(await keys({ key: 'k', ctrlKey: true })).toBe(true);
  expect(await keys({ key: 'K', metaKey: true }, title)).toBe(true);
  expect(await keys({ key: '/' })).toBe(true);
  expect(await keys({ key: '/', shiftKey: true })).toBe(true);
  expect(await keys({ key: '/' }, title)).toBe(false);
  expect(await keys({ key: 'k' })).toBe(false);
  expect(await keys({ key: 'k', ctrlKey: true, shiftKey: true })).toBe(false);
  expect(await keys({ key: '/', ctrlKey: true })).toBe(false);

  open();
  fireEvent.click(screen.getByRole('checkbox', { name: 'The / key opens this too' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(isOpen()).toBe(false));
  expect(await keys({ key: '/' })).toBe(false);
  expect(await keys({ key: 'k', ctrlKey: true })).toBe(true);
});

test('members are not told about systems, which they cannot look for', () => {
  start({}, 'member');
  open();
  expect(screen.getByText(/^A number such as/).textContent).not.toContain('systems');
});
