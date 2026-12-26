import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { duration, ease, gesture, inCss } from './motion';

const glide = `translate ${duration.normal}ms ${inCss(ease.glide)}`;

/**
 * A row that is pushed to the left, with a finger, a pen or a mouse, and then shows what lies
 * behind its end. It stays under the finger, and goes to the nearer of its two places when it is
 * let go. A row that is still on its way can be caught. The click that ends a swipe opens nothing.
 */
export function useSwipe(
  front: RefObject<HTMLElement | null>,
  behind: RefObject<HTMLElement | null>,
) {
  const [open, setOpen] = useState(false);
  const from = useRef<{ id: number; x: number; y: number; at: number } | null>(null);
  const swiping = useRef(false);
  const swiped = useRef(false);

  const width = () => behind.current?.offsetWidth ?? 0;
  const place = (x: number, gliding: boolean) => {
    const { style } = front.current!;
    style.transition = gliding ? glide : 'none';
    style.translate = x ? `${x}px` : '';
  };
  const settle = (toOpen: boolean) => {
    swiping.current = false;
    from.current = null;
    place(toOpen ? -width() : 0, true);
    setOpen(toOpen);
  };

  // Whatever is pressed next, somewhere else, closes it.
  useEffect(() => {
    if (!open) return;
    const row = front.current?.parentElement;
    const close = ({ target }: Event) => {
      if (target instanceof Node && row?.contains(target)) return;
      if (front.current) place(0, true);
      setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  });

  return {
    open,
    close: () => settle(false),
    handlers: {
      onPointerDown: ({ pointerId, button, clientX, clientY }: PointerEvent) => {
        swiped.current = false;
        if (button !== 0 || from.current) return;
        const at = Number.parseFloat(getComputedStyle(front.current!).translate) || 0;
        from.current = { id: pointerId, x: clientX, y: clientY, at };
      },
      onPointerMove: ({ pointerId, clientX, clientY, currentTarget }: PointerEvent) => {
        const start = from.current;
        if (!start || start.id !== pointerId) return;
        const [x, y] = [clientX - start.x, clientY - start.y];
        if (!swiping.current) {
          if (Math.hypot(x, y) < gesture.start) return;
          // Up or down is scrolling, or selecting text.
          if (Math.abs(x) <= Math.abs(y)) return void (from.current = null);
          swiping.current = swiped.current = true;
          currentTarget.setPointerCapture(pointerId);
        }
        const to = start.at + x;
        const most = -width();
        // Past its end it follows less and less.
        place(to < most ? most + (to - most) / 4 : Math.min(0, to), false);
      },
      onPointerUp: ({ pointerId, clientX }: PointerEvent) => {
        const start = from.current;
        if (start?.id !== pointerId) return;
        if (!swiping.current) return void (from.current = null);
        const moved = clientX - start.x;
        settle(open ? moved < gesture.open : moved < -gesture.open);
      },
      onPointerCancel: () => from.current && settle(open),
      onClickCapture: (event: MouseEvent) => {
        if (!swiped.current && !open) return;
        event.preventDefault();
        event.stopPropagation();
        // The row lies half aside: pressing it puts it back.
        if (!swiped.current) settle(false);
        swiped.current = false;
      },
      // The browser would drag the link away.
      onDragStart: (event: { preventDefault: () => void }) => event.preventDefault(),
    },
  };
}
