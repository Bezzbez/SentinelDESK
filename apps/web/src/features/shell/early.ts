type Typed = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

declare global {
  interface Window {
    early?: {
      stop: AbortController;
      typed: Map<Typed, string>;
      pressed?: HTMLButtonElement;
    };
  }
}

/**
 * A page shows its data before its own code has arrived. Links work at once, but what someone types
 * or presses in that moment would be lost. This runs in the page itself and remembers it.
 */
export const rememberEarly = `(() => {
  const early = (window.early = { stop: new AbortController(), typed: new Map() });
  const how = { capture: true, signal: early.stop.signal };
  addEventListener('input', ({ target }) => early.typed.set(target, target.value), how);
  addEventListener('click', ({ target }) => (early.pressed = target.closest('button')), how);
  addEventListener('submit', (event) => event.preventDefault(), how);
})()`;
