import type { Metadata } from 'next';
import { Findings } from '@/features/findings/findings';

export const metadata: Metadata = { title: 'Findings' };

export default function Page() {
  return <Findings />;
}
