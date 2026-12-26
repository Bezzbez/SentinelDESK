import type { Member } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { empty, failure, json, renderPage } from '@/test/render';
import { goTo, useAddress } from '@/test/work';
import { OrganizationGate } from '@/lib/organization';
import { People } from './people';
import { usePeople } from '@/queries/use-people';

vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden' }),
  useSearchParams: () => useAddress(),
}));
beforeEach(() => goTo('/'));
afterEach(cleanup);

const id = (n: number) => `3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f2c1${n}`;
const mara: Member = {
  id: id(1),
  name: 'Mara Lindqvist',
  role: 'admin',
  email: 'mara@halden.example',
  status: 'active',
  lastSeenAt: null,
  version: 1,
};
const jun: Member = {
  ...mara,
  id: id(2),
  name: 'Jun Park',
  role: 'member',
  email: 'jun@h.example',
  version: 4,
};

const me = (role: string) =>
  json({
    stage: 'full',
    user: {
      id: id(9),
      name: 'Mara Lindqvist',
      email: 'mara@halden.example',
      isPlatformAdmin: false,
    },
    organizations: [{ name: 'Halden Systems', slug: 'halden', role, membershipId: id(1) }],
  });
const page = (
  <OrganizationGate>
    <People />
  </OrganizationGate>
);

const suspended: Member = { ...jun, status: 'suspended' };

test('the API searches and filters, and clearing shows everyone again', async () => {
  goTo('/?status=suspended');
  vi.spyOn(window.history, 'replaceState').mockImplementation((_state, _title, url) =>
    goTo(String(url)),
  );
  renderPage(page, {
    'GET /me': me('manager'),
    'GET /orgs/halden/members?status=suspended': json({ members: [suspended], next: null }),
    'GET /orgs/halden/members?role=admin&status=suspended': json({ members: [], next: null }),
    'GET /orgs/halden/members?search=park+jun&role=admin&status=suspended': json({
      members: [],
      next: null,
    }),
    'GET /orgs/halden/members': json({ members: [mara, suspended], next: null }),
  });
  await screen.findByText('Jun Park');
  screen.getByText('1 person');
  expect(screen.queryByText('Mara Lindqvist')).toBeNull();
  fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'admin' } });
  await screen.findByText('No matching people');
  fireEvent.change(screen.getByLabelText('Search people'), { target: { value: ' park jun ' } });
  await waitFor(() => expect(screen.queryByText('Loading people')).toBeNull());
  await waitFor(() =>
    expect(window.location.search).toBe('?status=suspended&role=admin&search=park+jun'),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Show everyone' }));
  await screen.findByText('Mara Lindqvist');
  screen.getByText('2 people');
  expect(window.location.search).toBe('');
});

test('a long list comes in pages', async () => {
  renderPage(page, {
    'GET /me': me('manager'),
    'GET /orgs/halden/members': json({ members: [mara], next: 'abc' }),
    'GET /orgs/halden/members?cursor=abc': json({ members: [jun], next: null }),
  });
  await screen.findByText('First 1 person');
  fireEvent.click(screen.getByRole('button', { name: 'Show more people' }));
  await screen.findByText('Jun Park');
  screen.getByText('All 2 people are shown.');
});

test('choosing a person finds those on every page, and not before all are here', async () => {
  const seen: (string[] | undefined)[] = [];
  function Names() {
    const { people } = usePeople();
    seen.push(people?.map(({ name }) => name));
    return <p>{people?.map(({ name }) => name).join(', ')}</p>;
  }
  renderPage(
    <OrganizationGate>
      <Names />
    </OrganizationGate>,
    {
      'GET /me': me('admin'),
      'GET /orgs/halden/members?limit=100': json({ members: [mara], next: 'abc' }),
      'GET /orgs/halden/members?limit=100&cursor=abc': json({
        members: [jun, { ...suspended, id: id(3) }],
        next: null,
      }),
    },
  );
  await screen.findByText('Mara Lindqvist, Jun Park');
  expect(seen.filter((names) => names?.length === 1)).toEqual([]);
});

test('a member sees names and roles, without details or actions', async () => {
  const { requests } = renderPage(page, {
    'GET /me': me('member'),
    'GET /orgs/halden/members': json({
      members: [mara, jun].map(({ id, name, role }) => ({ id, name, role })),
      next: null,
    }),
  });
  await screen.findByText('Jun Park');
  expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Name', 'Role']);
  expect(screen.queryByRole('button', { name: 'Invite someone' })).toBeNull();
  expect(requests.map(({ route }) => route)).not.toContain('GET /orgs/halden/invitations');
});

const openMenu = async (item: string) => {
  const trigger = await screen.findByRole('button', { name: 'Actions for Jun Park' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
};

test('an admin changes a role with the version that was read', async () => {
  const { requests } = renderPage(page, {
    'GET /me': me('admin'),
    'GET /orgs/halden/members': json({ members: [mara, jun], next: null }),
    'GET /orgs/halden/invitations': json({ invitations: [], next: null }),
    [`PATCH /orgs/halden/members/${jun.id}`]: json({ ...jun, role: 'manager', version: 5 }),
  });
  await openMenu('Change role');
  fireEvent.click(await screen.findByRole('radio', { name: /Manager/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Change the role' }));
  await screen.findByText('Jun Park is now a manager.');
  expect(requests.findLast(({ body }) => body)?.body).toEqual({ role: 'manager', version: 4 });
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('Escape closes the role dialog at once when nothing was changed', async () => {
  renderPage(page, {
    'GET /me': me('admin'),
    'GET /orgs/halden/members': json({ members: [mara, jun], next: null }),
    'GET /orgs/halden/invitations': json({ invitations: [], next: null }),
  });
  await openMenu('Change role');
  await screen.findByRole('dialog');
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('a refusal is explained in the dialog, which stays open', async () => {
  renderPage(page, {
    'GET /me': me('admin'),
    'GET /orgs/halden/members': json({ members: [mara, jun], next: null }),
    'GET /orgs/halden/invitations': json({ invitations: [], next: null }),
    [`POST /orgs/halden/members/${jun.id}/suspend`]: failure(
      409,
      'LAST_ADMIN',
      'The last admin stays.',
    ),
  });
  await openMenu('Suspend');
  fireEvent.click(await screen.findByRole('button', { name: 'Suspend' }));
  fireEvent.click(screen.getByRole('button', { name: 'Press again: Suspend' }));
  await screen.findByText('The last admin stays.');
  expect(screen.getByRole('dialog', { name: 'Suspend Jun Park?' })).toBeTruthy();
});

test('revoking an invitation asks first, then removes it from the list', async () => {
  const invitation = {
    id: id(5),
    email: 'leo@halden.example',
    role: 'member',
    invitedBy: null,
    createdAt: '2026-12-24T10:00:00.000Z',
    expiresAt: '2026-12-31T10:00:00.000Z',
  };
  let invitations = [invitation];
  renderPage(page, {
    'GET /me': me('admin'),
    'GET /orgs/halden/members': json({ members: [mara, jun], next: null }),
    'GET /orgs/halden/invitations': () => json({ invitations, next: null })(),
    [`POST /orgs/halden/invitations/${invitation.id}/revoke`]: () => {
      invitations = [];
      return empty();
    },
  });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Revoke the invitation for leo@halden.example' }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Revoke the invitation' }));
  await waitFor(() => expect(screen.queryByText('leo@halden.example')).toBeNull());
  await screen.findByText(/No invitations are waiting/);
});

test('people are sorted by last sign-in only for those who see it', async () => {
  const route = 'GET /orgs/halden/members';
  goTo('/?sort=-lastSeen');
  vi.spyOn(window.history, 'replaceState').mockImplementation((_state, _title, url) =>
    goTo(String(url)),
  );
  renderPage(page, {
    'GET /me': me('manager'),
    'GET /orgs/halden/invitations': json({ invitations: [], next: null }),
    [`${route}?sort=-lastSeen`]: json({ members: [jun], next: null }),
    [`${route}?sort=role`]: json({ members: [mara], next: null }),
  });
  await screen.findByText('Jun Park');
  const heading = screen.getByRole('columnheader', { name: 'Last sign-in' });
  expect(heading.getAttribute('aria-sort')).toBe('descending');
  fireEvent.click(screen.getByRole('button', { name: 'Role' }));
  await screen.findByText('Mara Lindqvist');
  expect(window.location.search).toBe('?sort=role');
  cleanup();

  goTo('/?sort=-lastSeen');
  renderPage(page, {
    'GET /me': me('member'),
    [route]: json({ members: [{ id: mara.id, name: mara.name, role: 'admin' }], next: null }),
  });
  await screen.findByText('Mara Lindqvist');
  const orders = within(screen.getByLabelText('Sort by')).getAllByRole('option');
  expect(orders.map((option) => option.textContent)).toEqual([
    'Name, A to Z',
    'Name, Z to A',
    'Admins first',
    'Members first',
  ]);
});
