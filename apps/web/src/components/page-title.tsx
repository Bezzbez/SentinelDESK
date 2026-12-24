'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  children: ReactNode;
  /** Moves focus here when it appears, so a new step starts being read from its title. */
  takeFocus?: boolean;
  className?: string;
}

export function PageTitle({ children, takeFocus, className }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takeFocus) title.current?.focus();
  }, [takeFocus]);
  return (
    <h1 ref={title} tabIndex={-1} className={cn('text-3xl', className)}>
      {children}
    </h1>
  );
}
