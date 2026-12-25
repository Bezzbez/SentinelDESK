import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Settings } from '@/features/settings/settings';

export const metadata: Metadata = { title: 'Settings' };

export default function Route() {
  return (
    <Page>
      <Settings />
    </Page>
  );
}
