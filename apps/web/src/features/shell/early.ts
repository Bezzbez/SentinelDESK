type Typed = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

declare global {
  interface Window {
    early?: {
      stop: AbortController;
      typed: Map<Typed, string>;
      pressed?: HTMLButtonElement;
      search?: KeyboardEvent;
    };
  }
}

/**
 * A page shows its data before its own code has arrived. Links work at once, but what someone types
 * or presses in that moment would be lost. This runs in the page itself and remembers it. With
 * Ctrl+K the browser would even open its own search.
 */
export const rememberEarly = `(() => {
  const early = (window.early = { stop: new AbortController(), typed: new Map() });
  const how = { capture: true, signal: early.stop.signal };
  addEventListener('input', ({ target }) => early.typed.set(target, target.value), how);
  addEventListener('click', ({ target }) => (early.pressed = target.closest('button')), how);
  addEventListener('keydown', (event) => {
    const { ctrlKey, metaKey, altKey, shiftKey, key } = event;
    if (!(ctrlKey || metaKey) || altKey || shiftKey || key.toLowerCase() !== 'k') return;
    event.preventDefault();
    early.search = event;
  }, how);
  addEventListener('submit', (event) => event.preventDefault(), how);
})()`;
