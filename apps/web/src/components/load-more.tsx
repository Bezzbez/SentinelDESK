'use client';

import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Button } from './ui/button';
import { Problem } from './ui/notice';

interface Props {
  query: Pick<
    UseInfiniteQueryResult,
    'hasNextPage' | 'isFetchingNextPage' | 'isFetchNextPageError' | 'error' | 'fetchNextPage'
  >;
  action: string;
  /** Read out once the last page has arrived, such as "All 73 tasks are shown." */
  end: string;
}

/** Loads the next page of a list. */
export function LoadMore({ query, action, end }: Props) {
  const ending = useRef<HTMLParagraphElement>(null);
  const [used, setUsed] = useState(false);
  const load = async () => {
    setUsed(true);
    const { hasNextPage } = await query.fetchNextPage();
    // The button is gone now, so its focus moves on instead of getting lost.
    if (!hasNextPage) ending.current?.focus();
  };
  return (
    <div className="grid justify-items-center gap-3">
      <Problem>{query.isFetchNextPageError && query.error?.message}</Problem>
      {query.hasNextPage && (
        <Button look="quiet" busy={query.isFetchingNextPage} onClick={() => void load()}>
          {query.isFetchingNextPage ? 'Loading' : action}
        </Button>
      )}
      <p ref={ending} tabIndex={-1} className="text-sm text-soft outline-none">
        {used && !query.hasNextPage && end}
      </p>
    </div>
  );
}
