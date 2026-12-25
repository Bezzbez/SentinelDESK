'use client';

import Link from 'next/link';
import { useTabTitle } from '@/lib/use-tab-title';
import { Hexagon } from './brand/hexagon';
import { PageTitle } from './page-title';
import { buttonStyle } from './ui/button';

/** The same words whether a page is missing or not yours to see: the difference is not told. */
export function PageMissing() {
  useTabTitle('Page not found');
  return (
    <div className="grid justify-items-start gap-4 py-6">
      <Hexagon className="size-10" />
      <PageTitle>We couldn&apos;t find this page</PageTitle>
      <p className="max-w-md text-soft">
        The address may be incomplete, or the page may have moved.
      </p>
      <Link href="/" className={buttonStyle()}>
        Go to your workspace
      </Link>
    </div>
  );
}
