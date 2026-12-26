'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { answer } from '@/lib/motion';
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
  const [look, setLook] = useState<'busy' | 'done'>();
  if (busy && look !== 'busy') setLook('busy');
  if (!busy && failed && look) setLook(undefined);
  const since = useRef(0);
  useEffect(() => {
    if (busy) since.current = performance.now();
  }, [busy]);
  useEffect(() => {
    if (busy || !look) return;
    const working = look === 'busy';
    const left = working ? since.current + answer.working - performance.now() : answer.done;
    const next = setTimeout(() => setLook(working ? 'done' : undefined), Math.max(0, left));
    return () => clearTimeout(next);
  }, [busy, look]);
  const working = look === 'busy';
  return (
    <Button
      {...rest}
      aria-disabled={working || undefined}
      onClick={working ? (event) => event.preventDefault() : rest.onClick}
      data-state={look}
      className={cn('action-button', className)}
    >
      <span className="action-label inline-flex items-center gap-2">{children}</span>
      <span aria-hidden="true" className="action-bar">
        <span
          className={progress === undefined ? 'action-light' : 'action-part'}
          style={progress === undefined ? undefined : { scale: `${progress} 1` }}
        />
      </span>
      {look === 'done' && (
        <span
          aria-hidden="true"
          className="animate-count-up absolute inset-0 inline-flex items-center justify-center gap-2"
        >
          <DrawnCheck arriving />
          {done}
        </span>
      )}
    </Button>
  );
}
