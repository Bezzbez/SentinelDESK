'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { cn } from '@/lib/cn';
import { hold, isCalm } from '@/lib/motion';
import { buttonStyle } from './ui/button';

interface Props {
  /** What it does, in words. */
  children: string;
  /** Called once, when it was held until it was full. */
  onHeld: () => void;
  busy: boolean;
  time?: number;
}

const isPress = ({ key }: KeyboardEvent) => key === ' ' || key === 'Enter';

/**
 * Fills while it is held, with a mouse, a finger, Space or Enter, and empties when it is let go
 * early. Voice control and screen readers can only press, so for them it asks to be pressed twice.
 */
export function HoldButton({ children, onHeld, busy, time = hold.time }: Props) {
  const fill = useRef<HTMLSpanElement>(null);
  const filling = useRef<Animation>(null);
  /** Full, and nothing may start again until the answer is there. */
  const held = useRef(false);
  const byKey = useRef(false);
  const [asked, setAsked] = useState(false);

  const act = () => {
    if (held.current) return;
    held.current = true;
    onHeld();
  };
  const press = () => {
    if (busy || held.current) return;
    filling.current ??= fill.current!.animate(
      isCalm()
        ? { opacity: [0, 1], clipPath: ['inset(0)', 'inset(0)'] }
        : { clipPath: ['inset(0 100% 0 0)', 'inset(0)'] },
      { duration: time, fill: 'both' },
    );
    const now = filling.current;
    now.onfinish = () => now.playbackRate > 0 && act();
    now.playbackRate = 1;
    now.play();
  };
  const letGo = () => {
    const now = filling.current;
    if (!now || held.current) return;
    // Played backwards from its start, it would jump to its end.
    if (!now.currentTime) return now.cancel();
    now.playbackRate = -hold.backwards;
    now.play();
  };

  // It was refused: the button empties and can be held again.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy) {
      held.current = false;
      letGo();
    }
    wasBusy.current = busy;
  }, [busy]);
  useEffect(() => () => filling.current?.cancel(), []);

  const onClick = ({ detail }: MouseEvent) => {
    // The end of a press that was handled above.
    if (detail > 0 || byKey.current) return void (byKey.current = false);
    if (busy) return;
    if (asked) act();
    setAsked(!asked);
  };
  const words = asked ? `Press again: ${children}` : children;
  return (
    <button
      type="button"
      aria-disabled={busy || undefined}
      onClick={onClick}
      onPointerDown={({ button }) => {
        byKey.current = false;
        if (button === 0) press();
      }}
      onPointerUp={letGo}
      onPointerLeave={letGo}
      onPointerCancel={letGo}
      // A finger that rests would open the menu of the browser.
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (!isPress(event)) return;
        event.preventDefault();
        byKey.current = true;
        if (!event.repeat) press();
      }}
      onKeyUp={(event) => {
        if (!isPress(event)) return;
        event.preventDefault();
        letGo();
        byKey.current = false;
      }}
      onBlur={() => {
        letGo();
        setAsked(false);
      }}
      className={cn(
        buttonStyle({ look: 'quiet' }),
        'relative touch-none overflow-hidden border-ink select-none hover:border-ink',
      )}
    >
      {words}
      <span
        ref={fill}
        aria-hidden="true"
        className="absolute inset-0 grid place-items-center bg-ink text-bg [clip-path:inset(0_100%_0_0)]"
      >
        {words}
      </span>
    </button>
  );
}
