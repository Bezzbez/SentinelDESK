import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { createQueryClient } from '@/lib/query-client';
import { unreadQuery } from '../notifications/queries';
import { usePagePrepared, type FirstAnswer } from './prepare';

vi.mock('next/navigation', () => ({
  usePathname: () => '/o/halden/projects',
  useSearchParams: () => new URLSearchParams(),
}));
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

const first: FirstAnswer[] = [
  { key: unreadQuery('halden').queryKey, data: { unread: 3, newest: null } },
];
function Unread() {
  usePagePrepared(first);
  return <p>{useQuery({ ...unreadQuery('halden'), enabled: false }).data?.unread ?? 'unknown'}</p>;
}
const page = (client = createQueryClient()) => (
  <QueryClientProvider client={client}>
    <Unread />
  </QueryClientProvider>
);

test('the first page is complete before the browser asks for anything', async () => {
  const ask = vi.fn();
  vi.stubGlobal('fetch', ask);
  const box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = renderToString(page());
  expect(box.textContent).toBe('3');
  const problem = vi.fn();
  await act(async () => void hydrateRoot(box, page(), { onRecoverableError: problem }));
  expect(box.textContent).toBe('3');
  expect(problem).not.toHaveBeenCalled();
  expect(ask).not.toHaveBeenCalled();
});

test('the same answers are too old when the frame is shown again later', () => {
  const ask = vi.fn(() => new Promise(() => {}));
  vi.stubGlobal('fetch', ask);
  const client = createQueryClient();
  render(page(client));
  expect(screen.getByText('unknown')).toBeTruthy();
  expect(ask).toHaveBeenCalledOnce();
  cleanup();
  client.setQueryData(unreadQuery('halden').queryKey, { unread: 0, newest: null });
  render(page(client));
  expect(screen.getByText('0')).toBeTruthy();
});
