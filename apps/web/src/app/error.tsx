'use client';

import { Hexagon } from '@/components/brand/hexagon';
import { Button } from '@/components/ui/button';

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-start gap-4 p-6">
      <Hexagon className="size-10" />
      <h1 className="text-3xl">This page stopped working</h1>
      <p className="max-w-md text-soft">
        Nothing you saved is lost. Try again, or reload the page if it keeps happening.
      </p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
