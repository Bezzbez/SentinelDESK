import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { duration, ease, inCss, isCalm } from './motion';

const glide = { duration: duration.normal, easing: inCss(ease.glide) };

/**
 * When one entry of a list goes away, the ones below it move up instead of jumping. The entry itself
 * leaves at once, so that nothing can be pressed or focused in something that no longer exists.
 */
export function useCloseGap(list: RefObject<HTMLElement | null>, keys: string[]) {
  const height = useRef(0);
  const before = useRef(keys);
  const now = keys.join('\n');

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(() => (height.current = list.current?.offsetHeight ?? 0));
    if (list.current) watcher.observe(list.current);
    return () => watcher.disconnect();
  }, [list]);

  useLayoutEffect(() => {
    const [was, is] = [before.current, now ? now.split('\n') : []];
    before.current = is;
    const place = was.findIndex((key, index) => key !== is[index]);
    const oneLeft =
      was.length === is.length + 1 &&
      was.slice(place + 1).join('\n') === is.slice(place).join('\n');
    if (!oneLeft || !list.current || isCalm()) return;
    const gap = height.current - list.current.offsetHeight;
    if (gap <= 0) return;
    for (const entry of [...list.current.children].slice(place))
      entry.animate({ translate: [`0 ${gap}px`, '0 0'] }, glide);
  }, [now, list]);
}
