import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useHydrated } from '@/lib/use-hydrated';
import { asksOf } from './asks';

/** An answer of the API that came with the page: `first-view.ts`. */
export interface FirstAnswer {
  key: QueryKey;
  data: unknown;
}

/**
 * Asks for a page's data while the page is being drawn. Its own requests start only after it has
 * glided into place, and on the first visit only once it is known who is signed in.
 *
 * The first page usually brings its answers with it. They count only while that page starts: Next
 * may show this frame again later with the same ones, and by then they are old.
 */
export function usePagePrepared(first: FirstAnswer[]) {
  const client = useQueryClient();
  const path = usePathname();
  const search = useSearchParams();
  const starting = !useHydrated();
  const [prepared, setPrepared] = useState(() => {
    if (!starting || !first.length) return undefined;
    for (const { key, data } of first) client.setQueryData(key, data);
    return path;
  });
  if (typeof window === 'undefined' || prepared === path) return;
  setPrepared(path);
  for (const ask of asksOf(path, search)) void ask(client);
}
