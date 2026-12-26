import type { Task, TaskStatus } from '@sentineldesk/contracts';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { movesFrom } from './moves';

/** A finger rests this long before the card lifts. Moving earlier scrolls the page as usual. */
const hold = 350;
/** How far a press may wander and still be a click, or a finger that rests. */
const slack = 8;
/** Near the top or bottom edge the page scrolls along, up to this many pixels a frame. */
const edge = 90;
const fastest = 14;
const backIn = 200;

export interface Dragged {
  task: Task;
  allowed: TaskStatus[];
  over: TaskStatus | null;
}

interface Press extends Dragged {
  card: HTMLElement;
  pointer: number;
  touch: boolean;
  /** Where the pointer went down, and where it is now, in the window. */
  from: { x: number; y: number };
  at: { x: number; y: number };
  /** Set while the card is lifted: where it and the page were then. */
  lifted: { card: DOMRect; scrollX: number; scrollY: number } | null;
  stop: () => void;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const between = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** `translate` is not the `transform` that Motion uses, so a card can be held and glide in turn. */
function place({ style }: HTMLElement, x: number, y: number) {
  style.transition = '';
  style.translate = `${x}px ${y}px`;
  style.zIndex = '5';
}
/** Lets the card return to its column. With reduced motion the style sheet makes this instant. */
function putBack({ style }: HTMLElement) {
  if (!style.translate) return;
  style.transition = ['translate', 'rotate', 'scale']
    .map((one) => `${one} ${backIn}ms ease-out`)
    .join();
  style.translate = '0px';
  setTimeout(() => {
    if (style.translate === '0px') style.translate = style.transition = style.zIndex = '';
  }, backIn);
}

/** The click at the end of a drag must not open the card's link, also not after Escape. */
function swallowClick(pointer: number) {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const listening = new AbortController();
  const { signal } = listening;
  const released = (event: PointerEvent) => {
    if (event.pointerId === pointer) setTimeout(() => listening.abort(), 50);
  };
  addEventListener('click', swallow, { capture: true, signal });
  addEventListener('pointerup', released, { signal });
  addEventListener('pointercancel', released, { signal });
}

/**
 * Dragging cards with a mouse or a finger. It is written here because Motion's own dragging knows no
 * long press and would make the board a larger download.
 * `onDrop` answers when the move is saved. Until then the card stays where it was dropped.
 */
export function useCardDrag(onDrop: (task: Task, to: TaskStatus) => Promise<unknown>) {
  const board = useRef<HTMLDivElement>(null);
  const press = useRef<Press>(null);
  const [dragged, setDragged] = useState<Dragged | null>(null);

  useEffect(() => {
    const area = board.current!;
    // Without these, a phone would scroll or open the link's menu while a card is lifted. The first
    // must be there before the finger comes down, and must be allowed to stop the scrolling.
    const keep = (event: Event) => {
      if (press.current?.lifted) event.preventDefault();
    };
    area.addEventListener('touchmove', keep, { passive: false });
    area.addEventListener('contextmenu', keep);
    return () => {
      area.removeEventListener('touchmove', keep);
      area.removeEventListener('contextmenu', keep);
      press.current?.stop();
    };
  }, []);

  /** The column under a point. Below a short column still counts, as far as its row goes. */
  function columnAt({ x, y }: Press['at']): TaskStatus | null {
    const columns = [...board.current!.querySelectorAll<HTMLElement>('[data-column]')].map(
      (column) => ({ column, box: column.getBoundingClientRect() }),
    );
    const found = columns.find(
      ({ box }) =>
        x >= box.left &&
        x <= box.right &&
        y >= box.top &&
        y <= Math.max(...columns.filter((c) => c.box.top === box.top).map((c) => c.box.bottom)),
    );
    return (found?.column.dataset.column as TaskStatus | undefined) ?? null;
  }

  /** Puts the card under the pointer, but never outside the board, which would widen the page. */
  function follow(now: Press) {
    const { card, from, at, lifted } = now;
    if (!lifted) return;
    const area = board.current!.getBoundingClientRect();
    const scrolled = { x: scrollX - lifted.scrollX, y: scrollY - lifted.scrollY };
    // Where the card would be without being dragged.
    const left = lifted.card.left - scrolled.x;
    const top = lifted.card.top - scrolled.y;
    place(
      card,
      between(at.x - from.x + scrolled.x, area.left - left, area.right - left - lifted.card.width),
      between(at.y - from.y + scrolled.y, area.top - top, area.bottom - top - lifted.card.height),
    );
    const over = columnAt(at);
    if (over === now.over) return;
    now.over = over;
    setDragged({ task: now.task, allowed: now.allowed, over });
  }

  function lift(now: Press) {
    now.lifted = { card: now.card.getBoundingClientRect(), scrollX, scrollY };
    getSelection()?.removeAllRanges();
    swallowClick(now.pointer);
    now.over = columnAt(now.at);
    setDragged({ task: now.task, allowed: now.allowed, over: now.over });
    follow(now);
    // With reduced motion only the card moves. The wheel still scrolls the page.
    if (!calm()) requestAnimationFrame(() => scrollAlong(now));
  }

  function scrollAlong(now: Press) {
    if (press.current !== now) return;
    const { y } = now.at;
    const beyond = y < edge ? y - edge : Math.max(0, y - (innerHeight - edge));
    if (beyond) scrollBy(0, between(beyond / edge, -1, 1) * fastest);
    requestAnimationFrame(() => scrollAlong(now));
  }

  function finish(drop: boolean) {
    const now = press.current;
    if (!now) return;
    now.stop();
    if (!now.lifted) return;
    const { card, task, over, allowed } = now;
    if (drop && card.isConnected && over && allowed.includes(over))
      onDrop(task, over).catch(() => putBack(card));
    else putBack(card);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>, task: Task) {
    const { currentTarget: card, target, pointerId, pointerType, clientX: x, clientY: y } = event;
    // The menu is drawn elsewhere, but React passes its events on to the card.
    if (press.current || !event.isPrimary || event.button !== 0 || !card.contains(target as Node))
      return;
    if ((target as Element).closest('button')) return;

    const listening = new AbortController();
    const { signal } = listening;
    const touch = pointerType !== 'mouse';
    const now: Press = {
      task,
      allowed: movesFrom(task).map(({ to }) => to),
      over: null,
      card,
      pointer: pointerId,
      touch,
      from: { x, y },
      at: { x, y },
      lifted: null,
      stop: () => {
        listening.abort();
        clearTimeout(timer);
        press.current = null;
        setDragged(null);
      },
    };
    const timer = touch ? setTimeout(() => lift(now), hold) : undefined;
    press.current = now;

    addEventListener(
      'pointermove',
      (moved) => {
        if (moved.pointerId !== pointerId) return;
        // The button was let go outside the window, or someone else moved the card meanwhile.
        if ((!touch && !moved.buttons) || !card.isConnected) return finish(false);
        now.at = { x: moved.clientX, y: moved.clientY };
        if (now.lifted) return follow(now);
        if (Math.hypot(now.at.x - x, now.at.y - y) < slack) return;
        if (touch) finish(false);
        else lift(now);
      },
      { signal },
    );
    addEventListener('pointerup', (up) => up.pointerId === pointerId && finish(true), { signal });
    addEventListener('pointercancel', (gone) => gone.pointerId === pointerId && finish(false), {
      signal,
    });
    addEventListener('blur', () => finish(false), { signal });
    addEventListener('scroll', () => follow(now), { signal });
    addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape' || !now.lifted) return;
        key.preventDefault();
        key.stopPropagation();
        finish(false);
      },
      { capture: true, signal },
    );
  }

  return { board, dragged, onPointerDown };
}
