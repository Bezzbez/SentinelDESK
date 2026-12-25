import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Notifications } from '@/features/notifications/notifications';

export const metadata: Metadata = { title: 'Notifications' };

export default function Route() {
  return (
    <Page>
      <Notifications />
    </Page>
  );
}
