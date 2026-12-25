import type { Metadata } from 'next';
import { AssessmentPage } from '@/features/assessments/assessment-page';

export const metadata: Metadata = { title: 'Assessment' };

export default function Page() {
  return <AssessmentPage />;
}
