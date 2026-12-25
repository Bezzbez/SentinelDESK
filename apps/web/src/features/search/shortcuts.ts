import { useEffect, useEffectEvent } from 'react';

const kept = 'sentineldesk.slash';

/** A single key can get in the way of speech input, so everyone can turn it off (WCAG 2.1.4). */
export function slashOpens(): boolean {
  try {
    return window.localStorage.getItem(kept) !== 'off';
  } catch {
    // The browser keeps nothing for this site, so nobody could have turned it off.
    return true;
  }
}
export function letSlashOpen(yes: boolean) {
  try {
    if (yes) window.localStorage.removeItem(kept);
    else window.localStorage.setItem(kept, 'off');
  } catch {
    // It stays as it was.
  }
}

export const onMac = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

const typing = 'input, textarea, select, [contenteditable], [role="menu"]';
const isSearchKey = (event: KeyboardEvent) => {
  const { key, ctrlKey, metaKey, altKey, shiftKey, target } = event;
  if (altKey) return false;
  if (ctrlKey || metaKey) return key.toLowerCase() === 'k' && !shiftKey;
  return key === '/' && !(target instanceof Element && target.closest(typing)) && slashOpens();
};

/** Ctrl+K or Cmd+K anywhere, and "/" outside of fields. Never on top of another dialog. */
export function useSearchKeys(onSearch: () => void) {
  const search = useEffectEvent(onSearch);
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isSearchKey(event)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      // The browser has its own search on these keys.
      event.preventDefault();
      search();
    };
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
}
