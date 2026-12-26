import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { barColor, themeCookie, toTheme, type Theme } from './kept-theme';
import { duration, ease, inCss, isCalm } from './motion';

const year = 365 * 24 * 60 * 60;
const listeners = new Set<() => void>();
const now = (): Theme => toTheme(document.documentElement.dataset.theme);

export const useTheme = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    now,
    // Only the server knows here, and nothing that it draws depends on this.
    () => undefined,
  );

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barColor[theme]);
  listeners.forEach((listener) => listener());
}

/** The new colors spread as a circle from the control that was pressed. */
export function changeTheme(theme: Theme, from: Element) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${themeCookie}=${theme}; Path=/; Max-Age=${year}; SameSite=Lax${secure}`;
  if (isCalm() || !('startViewTransition' in document)) return apply(theme);

  const { left, top, width, height } = from.getBoundingClientRect();
  const [x, y] = [left + width / 2, top + height / 2];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement;
  root.dataset.wipe = '';
  const wipe = document.startViewTransition(() => flushSync(() => apply(theme)));
  wipe.ready.then(
    () =>
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
        {
          duration: duration.slow * 1.5,
          easing: inCss(ease.glide),
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    // Another change came first, or the window is hidden. The colors are right already.
    () => undefined,
  );
  const over = () => delete root.dataset.wipe;
  wipe.finished.then(over, over);
}
