'use client';

import { useEffect, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { DrawnCheck } from '../drawn-check';
import { Button } from './button';

interface Props extends Omit<ComponentProps<typeof Button>, 'resting'> {
  busy: boolean;
  /** The last try was refused, so there is nothing to celebrate. */
  failed: boolean;
  /** Said for a moment after it worked. */
  done?: string;
  /** From 0 to 1, when it is known. */
  progress?: number;
}

/** How long the check stays. */
const shown = 1_800;

/**
 * For work that leaves its button on the page. The button flattens into a bar while the server
 * works, and comes back with a check. It keeps its size, so nothing around it moves. The check
 * appears only after a real answer.
 */
export function ActionButton({
  busy,
  failed,
  done = 'Saved',
  progress,
  className,
  children,
  ...rest
}: Props) {
  const [was, setWas] = useState({ busy, worked: false });
  if (was.busy !== busy) setWas({ busy, worked: was.busy && !failed });
  const { worked } = was;
  useEffect(() => {
    if (!worked) return;
    const over = setTimeout(() => setWas((now) => ({ ...now, worked: false })), shown);
    return () => clearTimeout(over);
  }, [worked]);
  return (
    <Button
      {...rest}
      aria-disabled={busy || undefined}
      onClick={busy ? (event) => event.preventDefault() : rest.onClick}
      data-state={busy ? 'busy' : worked ? 'done' : undefined}
      className={cn('action-button', className)}
    >
      <span className="action-label inline-flex items-center gap-2">{children}</span>
      <span aria-hidden="true" className="action-bar">
        <span
          className={progress === undefined ? 'action-light' : 'action-part'}
          style={progress === undefined ? undefined : { scale: `${progress} 1` }}
        />
      </span>
      {worked && (
        <span
          aria-hidden="true"
          className="animate-rise absolute inset-0 inline-flex items-center justify-center gap-2"
        >
          <DrawnCheck arriving />
          {done}
        </span>
      )}
    </Button>
  );
}
