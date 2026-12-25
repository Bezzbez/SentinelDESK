'use client';

import { PageBroken } from '@/components/page-broken';

export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center p-6">
      <PageBroken error={error} retry={reset} />
    </main>
  );
}
