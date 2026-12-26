import type { Me, PlatformOrganization } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { homeFor } from '@/lib/session';
import { failure, json, renderPage } from '@/test/render';
import { BottomBar } from '../shell/navigation';
import { Organizations } from './organizations';
import { suggestSlug } from './suggest-slug';

vi.mock('next/navigation', () => ({
  usePathname: () => '/platform',
  useRouter: () => ({ push: vi.fn() }),
}));
afterEach(cleanup);

const id = (n: number) => `3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f2c1${n}`;
const make = (n: number, name: string, more: Partial<PlatformOrganization> = {}) => ({
  id: id(n),
  name,
  slug: suggestSlug(name),
  status: 'active' as const,
  createdAt: '2026-12-01T10:00:00.000Z',
  waitingForAdmin: false,
  ...more,
});
const waiting = make(1, 'Aurora Rail', { waitingForAdmin: true });
const active = make(2, 'Halden Systems');
const suspended = make(3, 'Kestrel Payments', { status: 'suspended' });
const suspendedEarly = make(4, 'Lumen', { status: 'suspended', waitingForAdmin: true });
const list = {
  'GET /platform/orgs': json({ organizations: [waiting, active, suspended], next: null }),
};

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const valueOf = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value;
const openMenu = async (name: string) =>
  fireEvent.keyDown(await screen.findByRole('button', { name: `Actions for ${name}` }), {
    key: 'Enter',
  });

test('an address is suggested from the name', () => {
  expect(suggestSlug('Halden Systems')).toBe('halden-systems');
  expect(suggestSlug('  Malmö Stål & Co. ')).toBe('malmo-stal-co');
  expect(suggestSlug('Østerbro Straße')).toBe('osterbro-strasse');
  expect(suggestSlug('北京')).toBe('');
  expect(suggestSlug(`${'a'.repeat(59)} b`)).toBe('a'.repeat(59));
});

test.each([
  [waiting, 'Waiting for its first admin', ['Send the invitation again', 'Suspend']],
  [active, 'Active', ['Suspend']],
  [suspended, 'Suspended', ['Restore']],
  [suspendedEarly, 'Suspended', ['Restore']],
])('$name shows its state and only the actions that fit', async (organization, state, actions) => {
  renderPage(<Organizations />, {
    'GET /platform/orgs': json({ organizations: [organization], next: null }),
  });
  const row = (await screen.findByText(organization.name)).closest('tr');
  expect(within(row!).getByText(state)).toBeTruthy();
  await openMenu(organization.name);
  const items = await screen.findAllByRole('menuitem');
  expect(items.map((item) => item.textContent)).toEqual(actions);
});

test('the address follows the name until someone types their own', async () => {
  renderPage(<Organizations />, list);
  fireEvent.click(await screen.findByRole('button', { name: 'New organization' }));
  type('Name', 'North Wind');
  expect(valueOf('Address')).toBe('north-wind');
  type('Address', 'nw');
  type('Name', 'North Wind Labs');
  expect(valueOf('Address')).toBe('nw');
  type('Address', '');
  type('Name', 'North Wind Lab');
  expect(valueOf('Address')).toBe('north-wind-lab');
});

test('a taken address is explained at the field, then creating says who is invited', async () => {
  let answer = failure(409, 'SLUG_TAKEN', 'Taken.', { slug: 'Another one has this address.' });
  let organizations = [waiting];
  const { requests } = renderPage(<Organizations />, {
    'GET /platform/orgs': () => json({ organizations, next: null })(),
    'POST /platform/orgs': () => answer(),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'New organization' }));
  type('Name', 'Lumen');
  type("First admin's email", 'nadia@lumen.example');
  fireEvent.click(screen.getByRole('button', { name: 'Create and invite' }));
  await screen.findByText('Another one has this address.');
  expect(screen.getByLabelText('Address').getAttribute('aria-invalid')).toBe('true');

  const created = make(5, 'Lumen', { slug: 'lumen-2', waitingForAdmin: true });
  answer = json(created);
  organizations = [waiting, created];
  type('Address', 'lumen-2');
  fireEvent.click(screen.getByRole('button', { name: 'Create and invite' }));
  await screen.findByText(/nadia@lumen\.example is invited, and the link works for 7 days/);
  expect(requests.findLast(({ body }) => body)?.body).toEqual({
    name: 'Lumen',
    slug: 'lumen-2',
    adminEmail: 'nadia@lumen.example',
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  await screen.findByText('lumen-2');
});

test('inviting again after someone joined shows why not and refreshes the list', async () => {
  let organizations = [waiting];
  renderPage(<Organizations />, {
    'GET /platform/orgs': () => json({ organizations, next: null })(),
    [`POST /platform/orgs/${waiting.id}/invite-admin`]: () => {
      organizations = [{ ...waiting, waitingForAdmin: false }];
      return failure(409, 'ALREADY_JOINED', 'Someone has joined already.')();
    },
  });
  await openMenu(waiting.name);
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Send the invitation again' }));
  await screen.findByRole('dialog');
  type("First admin's email", 'nadia@aurora.example');
  fireEvent.click(screen.getByRole('button', { name: 'Send the invitation' }));
  await screen.findByText('Someone has joined already.');
  await waitFor(() => expect(screen.queryByText('Waiting for its first admin')).toBeNull());
});

test('suspending asks first and says that nothing is deleted', async () => {
  const { requests } = renderPage(<Organizations />, {
    ...list,
    [`POST /platform/orgs/${active.id}/suspend`]: json({ ...active, status: 'suspended' }),
  });
  await openMenu(active.name);
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Suspend' }));
  await screen.findByText('Nothing is deleted.');
  expect(requests).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Suspend' }));
  fireEvent.click(screen.getByRole('button', { name: 'Press again: Suspend' }));
  await screen.findByText('Halden Systems is suspended.');
});

test('many organizations come in pages, and the API searches them', async () => {
  const many = [1, 2, 3, 4, 5, 6].map((n) => make(n, `Org ${n}`));
  renderPage(<Organizations />, {
    'GET /platform/orgs': json({ organizations: many.slice(0, 5), next: 'abc' }),
    'GET /platform/orgs?cursor=abc': json({ organizations: many.slice(5), next: null }),
    'GET /platform/orgs?search=org+3': json({ organizations: [many[2]], next: null }),
    'GET /platform/orgs?search=nobody': json({ organizations: [], next: null }),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Show more organizations' }));
  await screen.findByText('Org 6');
  type('Search by name or address', 'org 3');
  await screen.findByText('1 organization');
  expect(screen.queryByText('Org 6')).toBeNull();
  type('Search by name or address', 'nobody');
  fireEvent.click(await screen.findByRole('button', { name: 'Show all organizations' }));
  await screen.findByText('Org 6');
  expect(valueOf('Search by name or address')).toBe('');
});

test('everyone else gets the normal not-found page', async () => {
  renderPage(<Organizations />, {
    'GET /platform/orgs': failure(404, 'NOT_FOUND', "We couldn't find that."),
  });
  await screen.findByRole('heading', { name: "We couldn't find this page" });
  expect(screen.queryByText('Organizations')).toBeNull();
});

const person = (isPlatformAdmin: boolean, organizations: Me['organizations'] = []): Me => ({
  stage: 'full',
  user: { id: id(9), name: 'Petra Novak', email: 'petra@desk.example', isPlatformAdmin },
  organizations,
});
const halden = { name: 'Halden', slug: 'halden', role: 'member' as const, membershipId: id(8) };

test('a platform admin without an organization starts at the list, others where everyone does', () => {
  expect(homeFor(person(true))).toBe('/platform');
  expect(homeFor(person(true, [halden]))).toBe('/o/halden');
  expect(homeFor(person(false))).toBeNull();
});

test('only platform admins see the link', async () => {
  const links = () => screen.getAllByRole('link').map((link) => link.textContent);
  const openMore = async () => {
    fireEvent.keyDown(screen.getByRole('button', { name: 'More' }), { key: 'Enter' });
    return (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
  };
  renderPage(<BottomBar me={person(false, [halden])} current={halden} />, {});
  expect(links()).toEqual(['Home', 'Projects', 'Tasks', 'Findings']);
  expect(await openMore()).toEqual(['People', 'Audit trail', 'Settings', 'Sign out']);
  cleanup();
  renderPage(<BottomBar me={person(true, [halden])} current={halden} />, {});
  // One of the places behind it is open now.
  expect(screen.getByRole('button', { name: 'More' }).getAttribute('aria-current')).toBe('true');
  expect(await openMore()).toEqual([
    'People',
    'Audit trail',
    'Settings',
    'Organizations',
    'Sign out',
  ]);
  cleanup();
  renderPage(<BottomBar me={person(true)} />, {});
  expect(links()).toEqual(['Organizations']);
  expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
});
