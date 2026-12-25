import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { DoorFrame } from '@/features/door/door-frame';
import { Entrance } from '@/features/door/entrance';
import { Landing } from '@/features/landing/landing';

export const metadata: Metadata = {
  title: { absolute: 'SentinelDesk: projects and security findings in one workspace' },
};

/**
 * Visitors get the landing page, and people with a session go on to their work. Only which page to
 * show depends on the cookie being there. Whether it is still valid is for the API to say.
 */
export default async function Page() {
  if (!(await cookies()).has('__Host-session')) return <Landing />;
  return (
    <DoorFrame>
      <Entrance />
    </DoorFrame>
  );
}
