import type { Metadata } from 'next';
import { NewEmail } from '@/features/door/new-email';

export const metadata: Metadata = { title: 'Confirm your new email' };

export default function Page() {
  return <NewEmail />;
}
