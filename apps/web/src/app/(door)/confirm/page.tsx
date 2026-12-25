import type { Metadata } from 'next';
import { ConfirmEmail } from '@/features/door/confirm-email';

export const metadata: Metadata = { title: 'Confirm your email' };

export default function Page() {
  return <ConfirmEmail />;
}
