import type { Metadata } from 'next';
import { Assessments } from '@/features/assessments/assessments';

export const metadata: Metadata = { title: 'Assessments' };

export default function Page() {
  return <Assessments />;
}
