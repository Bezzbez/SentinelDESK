import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-1.5 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-lg pr-2 font-medium wrap-anywhere text-soft transition-colors duration-fast hover:text-ink"
    >
      <ChevronLeft aria-hidden="true" className="size-5 shrink-0" />
      {children}
    </Link>
  );
}
