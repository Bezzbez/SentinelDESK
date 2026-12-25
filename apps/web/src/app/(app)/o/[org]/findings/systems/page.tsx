import type { Metadata } from 'next';
import { Systems } from '@/features/findings/systems';

export const metadata: Metadata = { title: 'Systems' };

export default function Page() {
  return <Systems />;
}
