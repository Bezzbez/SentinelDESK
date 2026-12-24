import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiFailure } from './api';

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: ApiFailure;
    queryMeta: { visitor?: boolean };
    mutationMeta: { visitor?: boolean };
  }
}

/** A full page load, so nothing of the last person stays in memory. */
export const leaveTo = (path: string) => window.location.replace(path);

/**
 * A 401 anywhere ends the page: cached data is dropped and the person goes to sign in.
 * `meta: { visitor: true }` marks calls that also make sense without a session.
 */
export function createQueryClient(leave: (path: string) => void = leaveTo): QueryClient {
  const watch = (failure: Error, visitor: boolean | undefined) => {
    if (visitor || !(failure instanceof ApiFailure) || failure.status !== 401) return;
    if (failure.code === 'SIGNED_OUT') {
      client.clear();
      leave('/sign-in?from=ended');
    } else if (failure.code === 'FINISH_SIGN_IN') {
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
        // Fail with a clear message when offline instead of waiting without a word.
        networkMode: 'always',
        retry: (count, { status }) => count < 2 && (status === 0 || status >= 500),
      },
      mutations: { networkMode: 'always' },
    },
  });
  return client;
}
