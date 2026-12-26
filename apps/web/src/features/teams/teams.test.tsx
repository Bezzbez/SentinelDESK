import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { empty, failure, json, renderPage } from '@/test/render';
import { id, jun, mara, priya, signedIn } from '@/test/work';
import { OrganizationGate } from '@/lib/organization';
import { Teams } from './teams';

vi.mock('next/navigation', () => ({ useParams: () => ({ org: 'halden' }) }));
afterEach(cleanup);

const mine = { id: id(50), name: 'Engineering', members: [jun, priya], version: 2 };
const other = { id: id(51), name: 'Security', members: [mara], version: 1 };
const renderTeams = (role: 'manager' | 'member', answers = {}) =>
  renderPage(
    <OrganizationGate>
      <Teams />
    </OrganizationGate>,
    { ...signedIn(role), 'GET /orgs/halden/teams': json({ teams: [mine, other] }), ...answers },
  );
const choose = async (item: string) => {
  fireEvent.keyDown(await screen.findByRole('button', { name: 'Actions for Engineering' }), {
    key: 'Enter',
  });
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

test('a manager can change only the teams they are in, a member none', async () => {
  renderTeams('manager');
  await screen.findByRole('button', { name: 'Actions for Engineering' });
  expect(screen.queryByRole('button', { name: 'Actions for Security' })).toBeNull();
  cleanup();
  renderTeams('member');
  await screen.findByText('Jun Park, Priya Nair');
  expect(screen.queryAllByRole('button')).toEqual([]);
});

test('changing people sends only the difference', async () => {
  const { requests } = renderTeams('manager', {
    [`POST /orgs/halden/teams/${mine.id}/members`]: json({ ...mine, members: [jun, mara] }),
  });
  await choose('Change people');
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Mara Lindqvist' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Priya Nair' }));
  press('Save the people');
  await screen.findByText('The people in Engineering are saved.');
  expect(requests.find(({ body }) => body)?.body).toEqual({ add: [mara.id], remove: [priya.id] });
});

test('a taken name is explained at the field', async () => {
  renderTeams('manager', {
    [`PATCH /orgs/halden/teams/${mine.id}`]: failure(409, 'TAKEN', 'Taken.', {
      name: 'Another team has this name.',
    }),
  });
  await choose('Rename');
  fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Security' } });
  press('Rename the team');
  await screen.findByText('Another team has this name.');
  screen.getByRole('dialog', { name: 'Rename Engineering' });
});

test('deleting says who loses access first', async () => {
  let teams = [mine, other];
  renderTeams('manager', {
    'GET /orgs/halden/teams': () => json({ teams })(),
    [`DELETE /orgs/halden/teams/${mine.id}`]: () => {
      teams = [other];
      return empty();
    },
  });
  await choose('Delete');
  await screen.findByText(/2 people will lose access to the projects they see only through/);
  press('Delete the team');
  fireEvent.click(screen.getByRole('button', { name: 'Press again: Delete the team' }));
  await screen.findByText('Engineering is deleted.');
  await waitFor(() => expect(screen.queryByText('Jun Park, Priya Nair')).toBeNull());
});
