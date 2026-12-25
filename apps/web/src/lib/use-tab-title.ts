import { useEffect } from 'react';

/**
 * Names the browser tab after what the page has loaded. The server cannot do it: only the browser
 * asks the API, with the person's own session.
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
