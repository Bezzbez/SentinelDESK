'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { hasDrafts } from '@/lib/drafts';
import { createQueryClient, leaveTo } from '@/lib/query-client';
import { hasUnsaved } from '@/lib/unsaved';
import { Announcer } from './announcer';
import { SessionEnded } from './session-ended';

export function Providers({ children }: { children: ReactNode }) {
  const [ended, setEnded] = useState(false);
  const [client] = useState(() =>
    createQueryClient(leaveTo, () => {
      // Long texts only. A date or a choice is quick to fill in again.
      // A draft can belong to a page that the person has left.
      const stays = hasUnsaved(document, 'textarea') || hasDrafts();
      if (stays) setEnded(true);
      return stays;
    }),
  );
  return (
    <QueryClientProvider client={client}>
      <Announcer>
        {children}
        {ended && <SessionEnded onBack={() => setEnded(false)} />}
      </Announcer>
    </QueryClientProvider>
  );
}
