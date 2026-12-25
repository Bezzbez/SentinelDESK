import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Organizations } from '@/features/platform/organizations';

export const metadata: Metadata = { title: 'Organizations' };

export default function Route() {
  return (
    <Page>
      <Organizations />
    </Page>
  );
}
