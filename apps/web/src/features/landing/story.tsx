'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** The part of the landing page that moves with scrolling. It reads just as well without that. */
export function Story({ children }: { children: ReactNode }) {
  const story = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let left = false;
    let undo = () => {};
    import('./motion').then(
      ({ startStory }) => {
        if (!left) undo = startStory(story.current!);
      },
      () => {},
    );
    return () => {
      left = true;
      undo();
    };
  }, []);
  return (
    <div ref={story} className="relative isolate">
      {children}
    </div>
  );
}
