import { auth, type Me } from '@sentineldesk/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { call } from './api';
import { draftsBelongTo } from './drafts';
import { forgetInvitation, noteInvitation } from './kept-invitation';
import { forgetPlace } from './kept-place';
import { meQuery } from './me-query';
import { forgetLists } from './list-address';
import { homePath, platformPath, stagePath } from './paths';
import { leaveTo } from './query-client';

export { meQuery };

/** The signed-in person. Without a session this leads to the sign-in page. */
export function useMe() {
  const me = useQuery({ ...meQuery, meta: {} });
  const person = me.data?.user.id;
  useEffect(() => {
    if (person) draftsBelongTo(person);
  }, [person]);
  return me;
}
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

/** `switching`: to the account that the invitation in this browser is for. */
export function useSignOut({ switching = false } = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => call(auth.signOut, { body: { keepInvitation: switching } }),
    onSuccess: () => {
      client.clear();
      forgetInvitation();
      if (switching) noteInvitation();
      forgetPlace();
      forgetLists();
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
      forgetLists();
      leaveTo('/sign-in?from=signed-out');
    };
    return () => channel.close();
  }, [client]);
}
