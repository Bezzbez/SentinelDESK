import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { rememberEarly } from '@/features/shell/early';
import { firstView } from '@/features/shell/first-view';
import { Shell } from '@/features/shell/shell';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [first, visitor] = await Promise.all([firstView(), headers()]);
  return (
    <>
      {first.length > 0 && (
        <script nonce={visitor.get('x-nonce') ?? undefined}>{rememberEarly}</script>
      )}
      <Shell first={first}>{children}</Shell>
    </>
  );
}
