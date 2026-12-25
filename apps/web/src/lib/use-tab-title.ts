import { useEffect } from 'react';

/**
 * Names the browser tab after what the page has loaded. Not on the server: only the first page
 * brings its data from there, and every later one gets it in the browser.
 */
export function useTabTitle(name: string | undefined) {
  useEffect(() => {
    if (!name) return;
    const before = document.title;
    const title = `${name} · SentinelDesk`;
    document.title = title;
    return () => {
      // The next page may have set its own already.
      if (document.title === title) document.title = before;
    };
  }, [name]);
}
