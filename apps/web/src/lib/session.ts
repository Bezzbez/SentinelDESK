import { auth, me, type Me } from '@sentineldesk/contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { call } from './api';
import { forgetInvitation, noteInvitation } from './kept-invitation';
import { forgetPlace } from './kept-place';
import { homePath, platformPath, stagePath } from './paths';
import { leaveTo } from './query-client';

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () => call(me.get),
  // Several parts of a page ask who is signed in, some of them a moment later.
  staleTime: 10_000,
});

/** The signed-in person. Without a session this leads to the sign-in page. */
export const useMe = () => useQuery({ ...meQuery, meta: {} });
/** The same, for pages that also work without a session. */
export const useVisitor = () => useQuery({ ...meQuery, meta: { visitor: true } });

/** Where someone belongs right now, or null when they have no organization yet. */
export function homeFor({ stage, user, organizations }: Me): string | null {
  if (stage !== 'full') return stagePath[stage];
  const first = organizations[0];
  if (first) return homePath(first.slug);
  return user.isPlatformAdmin ? platformPath : null;
}

const channelName = 'sentineldesk.session';

/** `invited`: they switch to the account that the invitation in this browser is for. */
export function useSignOut(invited?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => call(auth.signOut, { body: { keepInvitation: invited !== undefined } }),
    onSuccess: () => {
      client.clear();
      forgetInvitation();
      if (invited !== undefined) noteInvitation(invited);
      forgetPlace();
      const channel = new BroadcastChannel(channelName);
      channel.postMessage('signed-out');
      channel.close();
      leaveTo('/sign-in?from=signed-out');
    },
  });
}

/** Signing out in one tab also empties the others. */
export function useSignOutElsewhere() {
  const client = useQueryClient();
  useEffect(() => {
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = () => {
      client.clear();
      forgetPlace();
      leaveTo('/sign-in?from=signed-out');
    };
    return () => channel.close();
  }, [client]);
}
