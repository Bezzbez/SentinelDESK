import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

/** A line from one box to the next: straight out, a bend in the middle, and straight in. */
export interface Way {
  x1: number;
  y1: number;
  /** Before the arrow, which is 8 pixels long. */
  x2: number;
  y2: number;
  bend: number;
}

export function wayOf(x1: number, y1: number, end: number, y2: number): Way {
  const x2 = end - 8;
  return { x1, y1, x2, y2, bend: (x1 + x2) / 2 };
}

/** Where a light is after a part of the way, from 0 to 1, and where it is heading. */
export function pointOn({ x1, y1, x2, y2, bend }: Way, part: number) {
  const rest = 1 - part;
  // The curve that the line is drawn with.
  const x = rest ** 3 * x1 + 3 * rest * part * bend + part ** 3 * x2;
  const y = rest ** 2 * (rest + 3 * part) * y1 + part ** 2 * (part + 3 * rest) * y2;
  const dx = 3 * rest ** 2 * (bend - x1) + 3 * part ** 2 * (x2 - bend);
  const dy = 6 * rest * part * (y2 - y1);
  return { x, y, angle: Math.atan2(dy, dx) };
}

const parts = 24;

interface Props {
  way: Way;
  /** Lights start one after the other. */
  turn: number;
  paused: boolean;
  className?: string;
}

/**
 * Runs along a line for as long as someone works on it. It is moved with transforms only, which
 * the graphics chip does by itself: the page stays quick, however many lights there are.
 */
export function Light({ way, turn, paused, className }: Props) {
  const light = useRef<HTMLSpanElement>(null);
  const running = useRef<Animation>(null);

  useEffect(() => {
    const frames = Array.from({ length: parts + 1 }, (_, index) => {
      const part = index / parts;
      const { x, y, angle } = pointOn(way, part);
      return {
        transform: `translate(${x}px, ${y}px) rotate(${angle}rad) translate(-100%, -50%)`,
        opacity: Math.min(1, part * 5, (1 - part) * 5),
      };
    });
    const animation = light.current!.animate(frames, { duration: 2800, iterations: Infinity });
    animation.currentTime = (turn * 430) % 2800;
    running.current = animation;
    return () => animation.cancel();
  }, [way, turn]);

  useEffect(() => {
    if (paused) running.current?.pause();
    else running.current?.play();
  }, [paused, way]);

  return (
    <span
      ref={light}
      className={cn(
        'pointer-events-none absolute top-0 left-0 h-1 w-7 origin-top-left rounded-full bg-linear-to-r from-transparent via-current to-ink opacity-0 motion-reduce:hidden print:hidden',
        className,
      )}
    />
  );
}
