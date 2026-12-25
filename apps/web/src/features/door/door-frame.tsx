import Link from 'next/link';
import type { ReactNode } from 'react';
import { Wordmark } from '@/components/brand/wordmark';
import { Hall } from './hall';

export function DoorFrame({ children }: { children: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-dvh flex-col px-4 pt-7 pb-10 sm:px-[max(5vw,1.5rem)]">
      <Link href="/" prefetch={false} className="self-start rounded-lg">
        <Wordmark className="w-56 shrink-0" />
      </Link>
      <div className="animate-rise mb-auto w-full max-w-110 pt-[min(22dvh,12rem)] min-[761px]:mt-auto min-[761px]:pt-10">
        {children}
      </div>
      <Hall />
    </main>
  );
}
