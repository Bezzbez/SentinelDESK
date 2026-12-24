'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Loading } from './loading';

/** Moves on to another page of the app. */
export function Go({ to }: { to: string }) {
  const router = useRouter();
  useEffect(() => router.replace(to), [router, to]);
  return <Loading what="Opening your workspace" />;
}
