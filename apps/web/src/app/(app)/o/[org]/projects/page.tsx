import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Projects } from '@/features/projects/projects';

export const metadata: Metadata = { title: 'Projects' };

export default function Route() {
  return (
    <Page>
      <Projects />
    </Page>
  );
}
