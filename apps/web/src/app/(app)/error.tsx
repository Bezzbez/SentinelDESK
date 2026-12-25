'use client';

import { PageBroken } from '@/components/page-broken';

/** Only the page is replaced. The navigation around it goes on working. */
export default function WorkPageError({ error, reset }: { error: Error; reset: () => void }) {
  return <PageBroken error={error} retry={reset} />;
}
