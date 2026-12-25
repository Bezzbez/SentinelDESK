import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { HomePage } from '@/features/home/home-page';

export const metadata: Metadata = { title: 'Command center' };

export default function Route() {
  return (
    <Page>
      <HomePage />
    </Page>
  );
}
