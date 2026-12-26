import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiFailure } from './api';
import { forgetDrafts } from './drafts';
import { keepPlace } from './kept-place';

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: ApiFailure;
    queryMeta: { visitor?: boolean };
    mutationMeta: { visitor?: boolean };
  }
}

/** A full page load, so nothing of the last person stays in memory. */
export function leaveTo(path: string) {
  // With a draft the browser would ask first, and "Stay" would keep the page of someone who is out.
  forgetDrafts();
  window.location.replace(path);
}

/**
 * A 401 anywhere ends the page: cached data is dropped and the person goes to sign in.
 * `meta: { visitor: true }` marks calls that also make sense without a session.
 * `stay` can hold on to the page when something typed on it would be lost.
 */
export function createQueryClient(
  leave: (path: string) => void = leaveTo,
  stay: () => boolean = () => false,
): QueryClient {
  const watch = (failure: Error, visitor: boolean | undefined) => {
    if (visitor || !(failure instanceof ApiFailure) || failure.status !== 401) return;
    if (failure.code === 'SIGNED_OUT') {
      if (stay()) return;
      const wasIn = client.getQueryData(['me']) !== undefined;
      keepPlace();
      client.clear();
      leave(`/sign-in?from=${wasIn ? 'ended' : 'needed'}`);
    } else if (failure.code === 'FINISH_SIGN_IN') {
      keepPlace();
      client.clear();
      leave('/');
    }
  };

  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (failure, query) => watch(failure, query.meta?.visitor),
    }),
    mutationCache: new MutationCache({
      onError: (failure, _values, _result, mutation) => watch(failure, mutation.meta?.visitor),
    }),
    defaultOptions: {
      queries: {
        // Data that was asked for on the way to a page is still new when the page opens. Anything
        // else that asks, such as a form after a clash, always gets what is saved now.
        refetchOnMount: ({ state }) =>
          state.isInvalidated || Date.now() - state.dataUpdatedAt > 2_000,
        // Fail with a clear message when offline instead of waiting without a word.
        networkMode: 'always',
        retry: (count, { status }) => count < 2 && (status === 0 || status >= 500),
      },
      mutations: { networkMode: 'always' },
    },
  });
  return client;
}
