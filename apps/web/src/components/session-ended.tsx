'use client';

import { useQueryClient } from '@tanstack/react-query';
import { AlertDialog } from 'radix-ui';
import { useState } from 'react';
import { ApiFailure } from '@/lib/api';
import { leaveTo } from '@/lib/query-client';
import { meQuery } from '@/lib/session';
import { Button, buttonStyle } from './ui/button';
import { ModalActions } from './ui/modal';
import { Problem } from './ui/notice';

/**
 * Shown instead of the sign-in page when a text is not saved yet: the person signs in in another
 * tab and goes on here. Somebody else who signs in there never gets this page.
 */
export function SessionEnded({ onBack }: { onBack: () => void }) {
  const client = useQueryClient();
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string>();

  const check = async () => {
    setChecking(true);
    setProblem(undefined);
    const before = client.getQueryData(meQuery.queryKey);
    try {
      const now = await client.fetchQuery({ ...meQuery, staleTime: 0, meta: { visitor: true } });
      if (now.user.id !== before?.user.id) return leaveTo('/');
      if (now.stage === 'full') {
        onBack();
        void client.invalidateQueries();
      } else setProblem('Finish signing in in the other tab first.');
    } catch (failure) {
      setProblem(
        failure instanceof ApiFailure && failure.status !== 401
          ? failure.message
          : 'You are not signed in yet.',
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <AlertDialog.Root open>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-bg/95" />
        <AlertDialog.Content
          onEscapeKeyDown={(event) => event.preventDefault()}
          className="lit animate-rise fixed inset-x-4 top-1/2 z-50 mx-auto grid max-w-lg -translate-y-1/2 gap-4 rounded-xl p-6"
        >
          <AlertDialog.Title className="text-xl">You were signed out</AlertDialog.Title>
          <AlertDialog.Description className="text-soft">
            What you typed is not saved, but it is still here. Sign in again in a new tab, then come
            back and go on.
          </AlertDialog.Description>
          <Problem>{problem}</Problem>
          <ModalActions>
            <Button look="quiet" onClick={() => leaveTo('/sign-in?from=ended')}>
              Leave without saving
            </Button>
            <a
              href="/sign-in"
              target="_blank"
              rel="noopener noreferrer"
              className={buttonStyle({ look: 'quiet' })}
            >
              Sign in in a new tab
            </a>
            <Button busy={checking} onClick={() => void check()}>
              I have signed in
            </Button>
          </ModalActions>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
