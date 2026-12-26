'use client';

import { useState } from 'react';

/** Rolls to its new value when it changes: from below when it grows, from above when it shrinks. */
export function ChangingNumber({ n }: { n: number }) {
  const [seen, setSeen] = useState({ n, look: '' });
  if (seen.n !== n) setSeen({ n, look: n > seen.n ? 'animate-count-up' : 'animate-count-down' });
  return (
    <span key={n} className={`inline-block ${seen.look}`}>
      {n}
    </span>
  );
}
