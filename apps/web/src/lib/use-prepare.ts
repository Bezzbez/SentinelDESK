import { useQueryClient, type FetchQueryOptions, type QueryKey } from '@tanstack/react-query';
import type { ApiFailure } from './api';

/**
 * Loads what a link leads to as soon as someone points at it or reaches it by keyboard, so that
 * the page can open complete. The page itself still asks for the newest state.
 */
export function usePrepare<Data, Key extends QueryKey>(
  query: FetchQueryOptions<Data, ApiFailure, Data, Key>,
) {
  const client = useQueryClient();
  const prepare = () => void client.prefetchQuery({ ...query, staleTime: 10_000 });
  return { onPointerEnter: prepare, onFocus: prepare };
}
