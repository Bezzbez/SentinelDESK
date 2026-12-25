import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Tasks } from '@/features/tasks/tasks';

export const metadata: Metadata = { title: 'Tasks' };

export default function Route() {
  return (
    <Page>
      <Tasks />
    </Page>
  );
}
