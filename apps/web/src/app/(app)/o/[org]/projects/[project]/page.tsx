import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { ProjectPage } from '@/features/projects/project-page';

export const metadata: Metadata = { title: 'Project' };

export default function Route() {
  return (
    <Page>
      <ProjectPage />
    </Page>
  );
}
