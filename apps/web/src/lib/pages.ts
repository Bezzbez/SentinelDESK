import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { useEffect } from 'react';

/** For lists that come in pages: `next` of one page is the cursor of the following one. */
export const inPages = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: ({ next }: { next: string | null }) => next ?? undefined,
};

/** One list out of its pages. A row that moved while they were loading can be in two of them. */
export const joinPages = <Row extends { id: string } | { number: number }>(
  pages: Row[][],
): Row[] => [
  ...new Map(pages.flat().map((row) => ['number' in row ? row.number : row.id, row])).values(),
];

type Pages = Pick<
  UseInfiniteQueryResult,
  'hasNextPage' | 'isFetching' | 'isError' | 'fetchNextPage'
>;

/** Keeps loading until every page is here, and stops at a problem. */
export function useAllPages({ hasNextPage, isFetching, isError, fetchNextPage }: Pages) {
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);
}
