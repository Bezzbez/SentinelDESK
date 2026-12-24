import type { Metadata } from 'next';
import { InvitationPage } from '@/features/door/invitation';

export const metadata: Metadata = { title: 'Your invitation' };

export default function Page() {
  return <InvitationPage />;
}
