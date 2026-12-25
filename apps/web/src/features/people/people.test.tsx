import type { Member } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { empty, failure, json, renderPage } from '@/test/render';
import { goTo, useAddress } from '@/test/work';
import { OrganizationGate } from '../shell/organization';
import { filterMembers } from './filter-members';
import { People } from './people';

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

test('search needs every word and the role filter narrows it', () => {
  expect(filterMembers([mara, jun], 'park jun', 'all')).toEqual([jun]);
  expect(filterMembers([mara, jun], 'halden.example', 'all')).toEqual([mara]);
  expect(filterMembers([mara, jun], '', 'admin')).toEqual([mara]);
  expect(filterMembers([mara, jun], '', 'all', 'suspended')).toEqual([]);
});

test('the address chooses a status, and clearing the filters shows everyone again', async () => {
  goTo('/?status=suspended');
  vi.spyOn(window.history, 'replaceState').mockImplementation((_state, _title, url) =>
    goTo(String(url)),
  );
  renderPage(page, {
    'GET /me': me('manager'),
    'GET /orgs/halden/members': json({ members: [mara, { ...jun, status: 'suspended' }] }),
  });
  await screen.findByText('Jun Park');
  screen.getByText('1 of 2 people');
  expect(screen.queryByText('Mara Lindqvist')).toBeNull();
  fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'admin' } });
  fireEvent.click(screen.getByRole('button', { name: 'Show everyone' }));
  await screen.findByText('Mara Lindqvist');
  screen.getByText('2 people');
  expect(window.location.search).toBe('');
});

test('a member sees names and roles, without details or actions', async () => {
  const { requests } = renderPage(page, {
    'GET /me': me('member'),
    'GET /orgs/halden/members': json({
      members: [mara, jun].map(({ id, name, role }) => ({ id, name, role })),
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
    'GET /orgs/halden/members': json({ members: [mara, jun] }),
    'GET /orgs/halden/invitations': json({ invitations: [] }),
    [`PATCH /orgs/halden/members/${jun.id}`]: json({ ...jun, role: 'manager', version: 5 }),
  });
  await openMenu('Change role');
  fireEvent.click(await screen.findByRole('radio', { name: /Manager/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Change the role' }));
  await screen.findByText('Jun Park is now a manager.');
  expect(requests.at(-1)?.body).toEqual({ role: 'manager', version: 4 });
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('a refusal is explained in the dialog, which stays open', async () => {
  renderPage(page, {
    'GET /me': me('admin'),
    'GET /orgs/halden/members': json({ members: [mara, jun] }),
    'GET /orgs/halden/invitations': json({ invitations: [] }),
    [`POST /orgs/halden/members/${jun.id}/suspend`]: failure(
      409,
      'LAST_ADMIN',
      'The last admin stays.',
    ),
  });
  await openMenu('Suspend');
  fireEvent.click(await screen.findByRole('button', { name: 'Suspend' }));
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
  renderPage(page, {
    'GET /me': me('admin'),
    'GET /orgs/halden/members': json({ members: [mara, jun] }),
    'GET /orgs/halden/invitations': json({ invitations: [invitation] }),
    [`POST /orgs/halden/invitations/${invitation.id}/revoke`]: empty,
  });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Revoke the invitation for leo@halden.example' }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Revoke the invitation' }));
  await waitFor(() => expect(screen.queryByText('leo@halden.example')).toBeNull());
  await screen.findByText(/No invitations are waiting/);
});
