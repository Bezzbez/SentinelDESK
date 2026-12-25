import type { Me } from '@sentineldesk/contracts';
import { expect, test, vi } from 'vitest';
import { ApiFailure } from './api';
import { forgetPlace, keepPlace, keptPlace } from './kept-place';
import { createQueryClient } from './query-client';

const signedOut = new ApiFailure(401, 'SIGNED_OUT', '');
const person = (slugs: string[]) =>
  ({
    stage: 'full',
    user: { id: '1', name: 'Jun', email: 'jun@halden.example', isPlatformAdmin: false },
    organizations: slugs.map((slug) => ({ slug })),
  }) as unknown as Me;

const run = async (failure: ApiFailure, visitor?: boolean) => {
  const leave = vi.fn();
  const client = createQueryClient(leave);
  client.setQueryData(['organization', 'halden', 'members'], 'private');
  await client
    .fetchQuery({
      queryKey: ['me'],
      queryFn: () => Promise.reject(failure),
      meta: { visitor },
    })
    .catch(() => undefined);
  return { leave, kept: client.getQueryData(['organization', 'halden', 'members']) };
};

test('an ended session clears cached data and leads to sign in', async () => {
  const { leave, kept } = await run(new ApiFailure(401, 'SIGNED_OUT', ''));
  expect(leave).toHaveBeenCalledExactlyOnceWith('/sign-in?from=needed');
  expect(kept).toBeUndefined();
});

test('an unfinished sign-in leads to the step that is missing', async () => {
  const { leave, kept } = await run(new ApiFailure(401, 'FINISH_SIGN_IN', ''));
  expect(leave).toHaveBeenCalledExactlyOnceWith('/');
  expect(kept).toBeUndefined();
});

test('a wrong password and pages for visitors stay where they are', async () => {
  expect((await run(new ApiFailure(401, 'WRONG_SIGN_IN', ''))).leave).not.toHaveBeenCalled();
  const visitor = await run(new ApiFailure(401, 'SIGNED_OUT', ''), true);
  expect(visitor.leave).not.toHaveBeenCalled();
  expect(visitor.kept).toBe('private');
});

test('a mutation that finds the session ended also leaves', async () => {
  const leave = vi.fn();
  const client = createQueryClient(leave);
  await client
    .getMutationCache()
    .build(client, { mutationFn: () => Promise.reject(new ApiFailure(401, 'SIGNED_OUT', '')) })
    .execute(undefined)
    .catch(() => undefined);
  expect(leave).toHaveBeenCalledWith('/sign-in?from=needed');
});

test('someone who was signed in is told that it ended, and the page they had open is kept', async () => {
  window.history.replaceState(null, '', '/o/halden/findings/6?a=1');
  const leave = vi.fn();
  const client = createQueryClient(leave);
  client.setQueryData(['me'], person(['halden']));
  await client
    .fetchQuery({ queryKey: ['x'], queryFn: () => Promise.reject(signedOut) })
    .catch(() => undefined);
  expect(leave).toHaveBeenCalledExactlyOnceWith('/sign-in?from=ended');
  expect(keptPlace(person(['halden']))).toBe('/o/halden/findings/6?a=1');
  // Somebody else who signs in here is not sent to a page that is not theirs.
  expect(keptPlace(person(['norrvik']))).toBeNull();
  expect(keptPlace(person(['hal']))).toBeNull();
  forgetPlace();
  expect(keptPlace(person(['halden']))).toBeNull();
});

test('only pages of the app are kept, and never an address of another site', () => {
  for (const pathname of ['//evil.example/o/halden', '/sign-in', '/other/o/halden', '/']) {
    keepPlace({ pathname, search: '' });
    expect(window.sessionStorage.length).toBe(0);
  }
  window.sessionStorage.setItem(
    'sentineldesk.place',
    JSON.stringify({ path: '//evil.example', until: Date.now() + 1000 }),
  );
  expect(keptPlace(person(['halden']))).toBeNull();
  forgetPlace();
});

test('nothing is thrown away while a typed text would be lost', async () => {
  const leave = vi.fn();
  const client = createQueryClient(leave, () => true);
  client.setQueryData(['x'], 'mine');
  await client
    .fetchQuery({ queryKey: ['me'], queryFn: () => Promise.reject(signedOut) })
    .catch(() => undefined);
  expect(leave).not.toHaveBeenCalled();
  expect(client.getQueryData(['x'])).toBe('mine');
});
