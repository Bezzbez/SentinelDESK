'use client';

import { useEffect, useRef } from 'react';

interface Props {
  /** What each field holds now, with its label. Undefined for fields nobody else changed. */
  changes: [label: string, now: string | null | undefined][];
}

/** After two people edited the same thing: what the other one saved. */
export function ChangedMeanwhile({ changes }: Props) {
  const made = changes.filter(([, now]) => now !== undefined);
  const list = useRef<HTMLDListElement>(null);
  // The button to save again is always in view, and this is what to read before pressing it.
  useEffect(() => {
    if (made.length) list.current?.scrollIntoView({ block: 'nearest' });
  }, [made.length]);
  if (!made.length) return null;
  return (
    <dl ref={list} className="grid gap-2 rounded-lg border border-line bg-navy px-3.5 py-3 text-sm">
      {made.map(([label, now]) => (
        <div key={label}>
          <dt className="text-soft">{label}, as someone else saved it</dt>
          <dd className="max-h-40 overflow-y-auto font-medium wrap-anywhere whitespace-pre-line">
            {now || 'Empty'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
