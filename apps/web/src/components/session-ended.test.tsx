import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { failure, json, renderPage } from '@/test/render';
import { signedIn } from '@/test/work';
import { SessionEnded } from './session-ended';

const leaveTo = vi.hoisted(() => vi.fn());
vi.mock('@/lib/query-client', async (original) => ({ ...(await original<object>()), leaveTo }));
afterEach(() => {
  cleanup();
  leaveTo.mockClear();
});

const me = async () => (await signedIn('member')['GET /me']!().json()) as { user: { id: string } };

test('goes on only when the same person is signed in again', async () => {
  let answer = failure(401, 'SIGNED_OUT', '');
  const onBack = vi.fn();
  const { client } = renderPage(<SessionEnded onBack={onBack} />, { 'GET /me': () => answer() });
  client.setQueryData(['me'], await me());
  const check = () => fireEvent.click(screen.getByRole('button', { name: 'I have signed in' }));

  check();
  await screen.findByText('You are not signed in yet.');
  answer = json({ ...(await me()), stage: 'code' });
  check();
  await screen.findByText('Finish signing in in the other tab first.');
  expect(onBack).not.toHaveBeenCalled();

  client.setQueryData(['me'], await me());
  answer = json(await me());
  check();
  await waitFor(() => expect(onBack).toHaveBeenCalledOnce());
  expect(leaveTo).not.toHaveBeenCalled();
});

test('somebody else never gets the page of the person before', async () => {
  const onBack = vi.fn();
  const mine = await me();
  const other = { ...mine, user: { ...mine.user, id: '3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f9999' } };
  const { client } = renderPage(<SessionEnded onBack={onBack} />, { 'GET /me': json(other) });
  client.setQueryData(['me'], mine);
  fireEvent.click(screen.getByRole('button', { name: 'I have signed in' }));
  await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('/'));
  expect(onBack).not.toHaveBeenCalled();
});
