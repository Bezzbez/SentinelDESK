import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { TaskPage } from '@/features/tasks/task-page';

export const metadata: Metadata = { title: 'Task' };

export default function Route() {
  return (
    <Page>
      <TaskPage />
    </Page>
  );
}
