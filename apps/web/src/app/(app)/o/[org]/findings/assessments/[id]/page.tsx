import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { AssessmentPage } from '@/features/assessments/assessment-page';

export const metadata: Metadata = { title: 'Assessment' };

export default function Route() {
  return (
    <Page>
      <AssessmentPage />
    </Page>
  );
}
