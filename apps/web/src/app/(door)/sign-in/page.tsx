import type { Metadata } from 'next';
import { SignIn, type CameFrom } from '@/features/door/sign-in';

export const metadata: Metadata = { title: 'Sign in' };

const known: CameFrom[] = ['ended', 'needed', 'signed-out', 'reset', 'joined', 'confirmed'];

interface Props {
  searchParams: Promise<{ from?: string | string[] }>;
}

export default async function Page({ searchParams }: Props) {
  const { from } = await searchParams;
  return <SignIn from={known.find((name) => name === from)} />;
}
