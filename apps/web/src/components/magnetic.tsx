'use client';

import { useRef, type ReactNode } from 'react';
import { gesture, isCalm } from '@/lib/motion';

/**
 * Whatever is inside comes a little towards the mouse, and goes back when it leaves. The outer
 * part stays where it is, so nothing around it moves and the place to click never runs away.
 */
export function Magnetic({
  children,
  strength = gesture.pull,
}: {
  children: ReactNode;
  strength?: number;
}) {
  const inner = useRef<HTMLSpanElement>(null);
  const move = (translate: string) => {
    if (inner.current) inner.current.style.translate = translate;
  };
  return (
    <span
      className="inline-flex"
      onPointerMove={({ clientX, clientY, currentTarget, pointerType }) => {
        if (pointerType !== 'mouse' || isCalm()) return;
        const { left, top, width, height } = currentTarget.getBoundingClientRect();
        const from = (at: number, start: number, size: number) =>
          Math.max(-1, Math.min(1, ((at - start) / size) * 2 - 1)) * strength;
        move(`${from(clientX, left, width)}px ${from(clientY, top, height)}px`);
      }}
      onPointerLeave={() => move('')}
    >
      <span ref={inner} className="inline-flex transition-[translate] duration-slow ease-glide">
        {children}
      </span>
    </span>
  );
}
