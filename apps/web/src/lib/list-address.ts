import { useEffect } from 'react';

/**
 * The filters each list was left with, so that "All findings" leads back to the same rows. Only in
 * memory: a search can hold words that should not stay in the browser.
 */
const left = new Map<string, string>();

/** For the page with the list. `filters` is the part of the address from the question mark on. */
export function useKeepList(path: string, filters: string) {
  useEffect(() => {
    left.set(path, filters);
  }, [path, filters]);
}

/** For the link back. Empty on the first page of a visit, so the server and the browser agree. */
export const lastList = (path: string) => path + (left.get(path) ?? '');

/** The next person to sign in here starts without them. */
export const forgetLists = () => left.clear();
