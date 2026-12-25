import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { People } from '@/features/people/people';

export const metadata: Metadata = { title: 'People' };

export default function Route() {
  return (
    <Page>
      <People />
    </Page>
  );
}
