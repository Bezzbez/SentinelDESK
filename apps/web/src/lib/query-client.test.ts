import { expect, test, vi } from 'vitest';
import { ApiFailure } from './api';
import { createQueryClient } from './query-client';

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
  expect(leave).toHaveBeenCalledExactlyOnceWith('/sign-in?from=ended');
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
  expect(leave).toHaveBeenCalledWith('/sign-in?from=ended');
});
