'use client';

import './globals.css';
import { PageBroken } from '@/components/page-broken';

/** When even the frame around every page fails. It has to bring its own. */
export default function EverythingBroken({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · SentinelDesk</title>
        <main className="grid min-h-dvh place-content-center p-6">
          <PageBroken error={error} retry={reset} />
        </main>
      </body>
    </html>
  );
}
