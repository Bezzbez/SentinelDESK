import { useEffect } from 'react';

/**
 * Names the browser tab after what the page has loaded. Not on the server: only the first page
 * brings its data from there, and every later one gets it in the browser.
 *
 * Next writes the general title of a page, such as "Task", in its own time: before or after the
 * data is here. So this watches the title, and gives the last one of Next back when it leaves.
 */
export function useTabTitle(name: string | undefined) {
  useEffect(() => {
    if (!name) return;
    const title = `${name} · SentinelDesk`;
    let general = '';
    const keep = () => {
      // For a moment there is none, between two pages. Setting it then would add a second one.
      if (!document.title || document.title === title) return;
      general = document.title;
      document.title = title;
    };
    keep();
    const watcher = new MutationObserver(keep);
    watcher.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => {
      watcher.disconnect();
      if (general && document.title === title) document.title = general;
    };
  }, [name]);
}
