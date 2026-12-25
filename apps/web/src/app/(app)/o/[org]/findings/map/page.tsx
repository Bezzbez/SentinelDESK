import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { FindingMap } from '@/features/map/map';

export const metadata: Metadata = { title: 'Map' };

export default function Route() {
  return (
    <Page>
      <FindingMap />
    </Page>
  );
}
