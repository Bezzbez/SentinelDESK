import { useEffect } from 'react';

/** Does what was asked for too early, now that the page can. */
export function useEarly() {
  useEffect(() => {
    const { early } = window;
    if (!early) return;
    early.stop.abort();
    window.early = undefined;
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
  }, []);
}
