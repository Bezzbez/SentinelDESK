'use client';

import { useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './spotlight-card.module.css';

/**
 * Glass that lights up under the pointer. Adapted from "Spotlight Card" of React Bits
 * (THIRD-PARTY-NOTICES.md). The light is one gradient in CSS that is moved, so nothing runs while
 * the pointer rests.
 */
export function SpotlightCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const light = useRef<HTMLSpanElement>(null);
  return (
    <div
      onPointerMove={(event) => {
        const { left, top } = event.currentTarget.getBoundingClientRect();
        light.current!.style.transform = `translate(${event.clientX - left}px, ${event.clientY - top}px)`;
      }}
      className={cn(
        styles.card,
        'relative isolate overflow-hidden rounded-xl border border-field/70 bg-panel/85 p-5',
        className,
      )}
    >
      <span ref={light} aria-hidden="true" className={styles.light} />
      {children}
    </div>
  );
}
