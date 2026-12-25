import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { Account } from '@/features/account/account';

export const metadata: Metadata = { title: 'Your account' };

export default function Route() {
  return (
    <Page>
      <Account />
    </Page>
  );
}
