import type { Metadata } from 'next';
import { FindingPage } from '@/features/findings/finding-page';

export const metadata: Metadata = { title: 'Finding' };

export default function Page() {
  return <FindingPage />;
}
