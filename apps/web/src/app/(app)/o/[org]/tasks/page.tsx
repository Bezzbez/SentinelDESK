import type { Metadata } from 'next';
import { Tasks } from '@/features/tasks/tasks';

export const metadata: Metadata = { title: 'Tasks' };

export default function Page() {
  return <Tasks />;
}
