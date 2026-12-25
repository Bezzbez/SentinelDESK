'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  children: ReactNode;
  /** Moves focus here when it appears, so a new step starts being read from its title. */
  takeFocus?: boolean;
  className?: string;
}

/** With very large text on a phone it stays small enough for its longest word. */
export function PageTitle({ children, takeFocus, className }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takeFocus) title.current?.focus();
  }, [takeFocus]);
  return (
    <h1 ref={title} tabIndex={-1} className={cn('text-[min(2rem,11vw)] leading-[1.15]', className)}>
      {children}
    </h1>
  );
}
