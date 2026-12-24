import type { Metadata } from 'next';
import { Entrance } from '@/features/door/entrance';

export const metadata: Metadata = { title: 'Your workspace' };

export default function Page() {
  return <Entrance />;
}
