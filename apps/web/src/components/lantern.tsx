'use client';

import { useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A panel with a soft light under the pointer. The light only moves, so nothing is redrawn. */
export function Lantern({ children, className }: { children: ReactNode; className?: string }) {
  const light = useRef<HTMLSpanElement>(null);
  return (
    <div
      className={cn('group/lantern relative isolate', className)}
      onPointerMove={({ clientX, clientY, currentTarget, pointerType }) => {
        if (pointerType !== 'mouse' || !light.current) return;
        const { left, top } = currentTarget.getBoundingClientRect();
        light.current.style.transform = `translate(${clientX - left}px, ${clientY - top}px)`;
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/lantern:opacity-100 motion-reduce:hidden print:hidden"
      >
        <span
          ref={light}
          className="absolute -top-56 -left-56 size-112 bg-[radial-gradient(closest-side,rgb(56_189_248/0.13),transparent)] will-change-transform"
        />
      </span>
      {children}
    </div>
  );
}
