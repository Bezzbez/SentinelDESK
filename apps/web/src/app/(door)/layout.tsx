import type { ReactNode } from 'react';
import { Wordmark } from '@/components/brand/wordmark';

export default function DoorLayout({ children }: { children: ReactNode }) {
  return (
    <main className="hall flex min-h-dvh flex-col px-4 pt-7 pb-10 sm:px-[max(5vw,1.5rem)]">
      <Wordmark className="w-56 shrink-0" />
      <div className="mb-auto w-full max-w-110 pt-[min(22dvh,12rem)] min-[761px]:mt-auto min-[761px]:pt-10">
        {children}
      </div>
    </main>
  );
}
