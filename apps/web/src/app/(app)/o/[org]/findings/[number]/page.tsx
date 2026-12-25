import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { FindingPage } from '@/features/findings/finding-page';

export const metadata: Metadata = { title: 'Finding' };

export default function Route() {
  return (
    <Page>
      <FindingPage />
    </Page>
  );
}
