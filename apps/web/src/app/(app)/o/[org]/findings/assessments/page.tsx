import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Assessments } from '@/features/assessments/assessments';

export const metadata: Metadata = { title: 'Assessments' };

export default function Route() {
  return (
    <Page>
      <Assessments />
    </Page>
  );
}
