'use client';

import { useEffect } from 'react';
import { reportProblem } from '@/lib/report-problem';
import { Hexagon } from './brand/hexagon';
import { Button } from './ui/button';

/** In place of a page that failed while it was being drawn. */
export function PageBroken({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => reportProblem(error), [error]);
  return (
    <div role="alert" className="grid justify-items-start gap-4 py-6">
      <Hexagon className="size-10" />
      <h1 className="text-3xl">This page stopped working</h1>
      <p className="max-w-md text-soft">
        Nothing you saved is lost, and we were told about it. Try again, or reload the page if it
        keeps happening.
      </p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
