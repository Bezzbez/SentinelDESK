'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './ui/button';

interface Props {
  /** How many of the filters inside are not as they start. */
  active: number;
  children: ReactNode;
}

/** On a phone the filters of a list wait behind one button, so that the list itself is in view. */
export function FilterFold({ active, children }: Props) {
  const [open, setOpen] = useState(false);
  const inside = useId();
  return (
    <>
      <Button
        look="quiet"
        aria-label={active > 0 ? `Filters, ${active} in use` : undefined}
        aria-expanded={open}
        aria-controls={inside}
        onClick={() => setOpen(!open)}
        className="px-4 sm:hidden"
      >
        <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0" />
        Filters
        {active > 0 && <span className="tabular-nums">({active})</span>}
      </Button>
      <div id={inside} className={cn('contents', !open && 'max-sm:hidden')}>
        {children}
      </div>
    </>
  );
}
