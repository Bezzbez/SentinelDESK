import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Report } from '@/features/assessments/report';

export const metadata: Metadata = { title: 'Report' };

export default function Route() {
  return (
    <Page>
      <Report />
    </Page>
  );
}
