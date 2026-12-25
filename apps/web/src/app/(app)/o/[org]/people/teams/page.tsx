import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Teams } from '@/features/teams/teams';

export const metadata: Metadata = { title: 'Teams' };

export default function Route() {
  return (
    <Page>
      <Teams />
    </Page>
  );
}
