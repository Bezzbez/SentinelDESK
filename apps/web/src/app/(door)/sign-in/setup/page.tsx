import type { Metadata } from 'next';
import { SetupStep } from '@/features/door/setup-step';

export const metadata: Metadata = { title: 'Add an authenticator app' };

export default function Page() {
  return <SetupStep />;
}
