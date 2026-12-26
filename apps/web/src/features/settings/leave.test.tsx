import type { Leaving, Role } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { empty, failure, json, renderPage } from '@/test/render';
import { id, signedIn } from '@/test/work';
import { OrganizationGate } from '@/lib/organization';
import { Settings } from './settings';

const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => {
  const router = { replace, push: vi.fn() };
  return { useParams: () => ({ org: 'halden' }), useRouter: () => router };
});
beforeEach(() => replace.mockReset());
afterEach(cleanup);

const free: Leaving = {
  lastAdmin: false,
  projects: [],
  tasks: [],
  findings: [],
  more: 0,
  hidden: false,
};
const open = (role: Role, left: Partial<Leaving>, answers: Parameters<typeof renderPage>[1] = {}) =>
  renderPage(
    <OrganizationGate>
      <Settings />
    </OrganizationGate>,
    {
      ...signedIn(role),
      'GET /orgs/halden/leaving': json({ ...free, ...left }),
      ...answers,
    },
  );

test('asks first, says what it means, then leaves', async () => {
  const { client, requests } = open('member', {}, { 'POST /orgs/halden/leave': empty });
  fireEvent.click(await screen.findByRole('button', { name: 'Leave the organization' }));
  const dialog = await screen.findByRole('dialog', { name: 'Leave Halden Systems?' });
  expect(dialog.textContent).toContain('an admin has to send you a new invitation');
  expect(requests.some(({ route }) => route.startsWith('POST'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  fireEvent.click(screen.getByRole('button', { name: 'Press again: Leave' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
  expect(client.getQueryData(['organization', 'halden', 'settings'])).toBeUndefined();
});

test.each([
  ['member', 'Ask a manager or an admin to give it to someone else.'],
  ['manager', 'Give it to someone else first.'],
] as const)('shows a %s what they must hand over', async (role, advice) => {
  open(role, {
    projects: [{ slug: 'portal', name: 'Customer portal' }],
    tasks: [{ id: id(201), title: 'Fix the login' }],
    findings: [{ number: 7, title: 'Open reports' }],
    more: 2,
    hidden: true,
  });
  await screen.findByText(new RegExp(advice));
  const paths = ['Customer portal', 'Fix the login', 'Open reports'].map((name) =>
    screen.getByRole('link', { name }).getAttribute('href'),
  );
  expect(paths).toEqual([
    '/o/halden/projects/portal',
    `/o/halden/tasks/${id(201)}`,
    '/o/halden/findings/7',
  ]);
  screen.getByText('And 2 more.');
  screen.getByText(/You also own work that you can no longer see/);
  expect(screen.queryByRole('button', { name: 'Leave the organization' })).toBeNull();
});

test('tells the last admin to name another one', async () => {
  open('admin', { lastAdmin: true });
  const link = await screen.findByRole('link', { name: 'Make someone else an admin' });
  expect(link.getAttribute('href')).toBe('/o/halden/people');
  expect(screen.queryByRole('button', { name: 'Leave the organization' })).toBeNull();
});

test('a refusal at the last moment is shown', async () => {
  open(
    'member',
    {},
    {
      'POST /orgs/halden/leave': failure(409, 'HAND_OVER_FIRST', 'Your work needs a new owner.'),
    },
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Leave the organization' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
  fireEvent.click(screen.getByRole('button', { name: 'Press again: Leave' }));
  await screen.findByText('Your work needs a new owner.');
  expect(replace).not.toHaveBeenCalled();
});
