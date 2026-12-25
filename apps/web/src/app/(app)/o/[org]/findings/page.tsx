import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Findings } from '@/features/findings/findings';

export const metadata: Metadata = { title: 'Findings' };

export default function Route() {
  return (
    <Page>
      <Findings />
    </Page>
  );
}
