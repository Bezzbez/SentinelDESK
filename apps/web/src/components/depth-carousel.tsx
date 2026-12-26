'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { gesture } from '@/lib/motion';
import styles from './depth-carousel.module.css';
import { PauseButton } from './pause-button';
import { buttonStyle } from './ui/button';

interface Props {
  label: string;
  cards: { name: string; about: string; picture: ReactNode }[];
}

/**
 * One card in front and its neighbours behind it. It turns when someone asks, by button, arrow
 * keys, dragging or pressing a neighbour, and never by itself. Only the lines behind it drift, and
 * they rest when it is out of sight or paused.
 */
export function DepthCarousel({ label, cards }: Props) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(false);
  const room = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; sure: boolean } | null>(null);
  const dragged = useRef(false);
  const last = cards.length - 1;
  const go = (to: number) => setAt(Math.max(0, Math.min(last, to)));

  useEffect(() => room.current!.style.setProperty('--card', String(at)), [at]);
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setSeen(entry!.isIntersecting));
    watcher.observe(room.current!);
    return () => watcher.disconnect();
  }, []);

  const pull = (x: number | null) => {
    const { style, dataset } = stage.current!;
    if (x === null) {
      delete dataset.dragged;
      style.removeProperty('--pull');
    } else {
      dataset.dragged = '';
      style.setProperty('--pull', `${x / 2}px`);
    }
  };
  const onPointerMove = ({ pointerId, clientX, clientY, currentTarget }: PointerEvent) => {
    const from = drag.current;
    if (from?.id !== pointerId) return;
    const [x, y] = [clientX - from.x, clientY - from.y];
    if (!from.sure) {
      if (Math.hypot(x, y) < gesture.start) return;
      if (Math.abs(x) <= Math.abs(y)) return void (drag.current = null);
      from.sure = dragged.current = true;
      currentTarget.setPointerCapture(pointerId);
    }
    pull(x);
  };
  const end = (x: number) => {
    drag.current = null;
    pull(null);
    if (Math.abs(x) > gesture.open) go(at - Math.sign(x));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    go(to);
  };
  const { name, about } = cards[at]!;
  const turn = 'size-11 p-0 aria-disabled:cursor-default aria-disabled:opacity-40';
  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="grid grid-cols-1 gap-6"
    >
      <div
        ref={room}
        onPointerDown={({ pointerId, button, clientX: x, clientY: y }) => {
          dragged.current = false;
          if (button === 0) drag.current = { id: pointerId, x, y, sure: false };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={({ clientX }) =>
          drag.current && end(drag.current.sure ? clientX - drag.current.x : 0)
        }
        onPointerCancel={() => drag.current && end(0)}
        onDragStart={(event) => event.preventDefault()}
        className={cn(styles.room, 'py-6', (paused || !seen) && styles.resting)}
      >
        <span aria-hidden="true" className={cn(styles.back, styles.far)} />
        <span aria-hidden="true" className={cn(styles.back, styles.near)} />
        <div ref={stage} className={styles.stage}>
          {cards.map((card, index) => (
            <div
              key={card.name}
              aria-hidden={index !== at}
              data-at={Math.max(-2, Math.min(2, index - at))}
              // The buttons below do the same for everyone who has no mouse.
              onClick={() => !dragged.current && go(index)}
              className={styles.card}
            >
              {card.picture}
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-184 flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div aria-live="polite" className="min-w-0 flex-[1_1_18rem]">
          <p className="text-sm text-soft">
            {at + 1} of {cards.length}
          </p>
          <div key={name} className="animate-rise">
            <h3 className="font-head text-xl font-semibold">{name}</h3>
            <p className="max-w-[52ch] text-soft">{about}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PauseButton paused={paused} onChange={setPaused} what="the background" />
          <button
            type="button"
            aria-label="Previous"
            aria-disabled={at === 0 || undefined}
            onClick={() => go(at - 1)}
            className={cn(buttonStyle({ look: 'quiet' }), turn)}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Next"
            aria-disabled={at === last || undefined}
            onClick={() => go(at + 1)}
            className={cn(buttonStyle({ look: 'quiet' }), turn)}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
    </section>
  );
}
