import type { Metadata } from 'next';
import { FindingMap } from '@/features/map/map';

export const metadata: Metadata = { title: 'Map' };

export default function Page() {
  return <FindingMap />;
}
