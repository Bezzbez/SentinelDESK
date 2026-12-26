import { useEffect } from 'react';

/** Does what was asked for too early, now that the page can. */
export function useEarly() {
  useEffect(() => {
    const { early } = window;
    if (!early) return;
    early.stop.abort();
    window.early = undefined;
    // Next follows changes of the address from its own effect, which runs after this one. A filter
    // that is chosen again before that changes the address, but not the list.
    queueMicrotask(() => {
      for (const [field, text] of early.typed) {
        if (!field.isConnected) continue;
        // React notes what is set through the field itself, and only tells a page about a difference.
        field.value = `${text} `;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(
          field,
          text,
        );
        field.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (early.pressed?.isConnected) early.pressed.click();
      // The keys of the search. The event itself was already refused to the browser.
      if (early.search) document.dispatchEvent(new KeyboardEvent('keydown', early.search));
    });
  }, []);
}
