'use client';

import { useEffect, useRef } from 'react';
import { isCalm } from '@/lib/motion';

interface Props {
  children: string;
  /** In milliseconds, for the whole text. */
  time?: number;
  /** What the letters are taken from before they are right. */
  letters?: string;
}

/**
 * Text that puts itself together, once, when it comes into view. The real text is always there and
 * keeps its place, for screen readers and for copying. Only a copy in front of it changes.
 */
export function DecodeText({
  children,
  time = 900,
  letters = 'ABCDEFHKLMNPRSTUXZ0123456789',
}: Props) {
  const real = useRef<HTMLSpanElement>(null);
  const copy = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const [text, front] = [real.current!, copy.current!];
    if (isCalm() || !('IntersectionObserver' in window)) return;
    let frame = 0;
    const end = () => {
      cancelAnimationFrame(frame);
      text.style.opacity = '';
      front.textContent = '';
    };
    const start = () => {
      const from = performance.now();
      let drawn = -1;
      const step = (now: number) => {
        const part = (now - from) / time;
        if (part >= 1) return end();
        // 25 times a second is enough for letters.
        if (now - drawn > 40) {
          drawn = now;
          const right = Math.floor(part * children.length);
          front.textContent = [...children]
            .map((letter, at) =>
              at < right || letter === ' '
                ? letter
                : letters[Math.floor(Math.random() * letters.length)],
            )
            .join('');
          text.style.opacity = '0';
        }
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        watcher.disconnect();
        start();
      },
      { threshold: 1 },
    );
    watcher.observe(text);
    return () => {
      watcher.disconnect();
      end();
    };
  }, [children, time, letters]);
  return (
    <span className="relative inline-block">
      <span ref={real}>{children}</span>
      <span
        ref={copy}
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden select-none"
      />
    </span>
  );
}
