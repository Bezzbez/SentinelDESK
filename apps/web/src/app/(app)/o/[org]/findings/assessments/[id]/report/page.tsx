import type { Metadata } from 'next';
import { Report } from '@/features/assessments/report';

export const metadata: Metadata = { title: 'Report' };

export default function Page() {
  return <Report />;
}
