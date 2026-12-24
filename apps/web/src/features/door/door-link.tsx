import Link from 'next/link';
import type { ComponentProps } from 'react';

export function DoorLink(props: ComponentProps<typeof Link>) {
  return (
    <Link
      className="inline-flex min-h-11 items-center justify-self-start text-blue underline-offset-4 hover:underline"
      {...props}
    />
  );
}
