import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Systems } from '@/features/findings/systems';

export const metadata: Metadata = { title: 'Systems' };

export default function Route() {
  return (
    <Page>
      <Systems />
    </Page>
  );
}
