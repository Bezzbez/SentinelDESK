import type { Metadata } from 'next';
import { CodeStep } from '@/features/door/code-step';

export const metadata: Metadata = { title: 'Enter your code' };

export default function Page() {
  return <CodeStep />;
}
