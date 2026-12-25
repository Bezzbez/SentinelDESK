'use client';

import { me, type ResponseOf } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Moment } from '@/components/moment';
import { useAnnounce } from '@/components/announcer';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { call } from '@/lib/api';
import { device } from '@/lib/format';
import { PasswordDialog } from './password-dialog';
import { sessionsQuery } from './queries';
import { Section } from '@/components/section';

type Session = ResponseOf<typeof me.sessions>['sessions'][number];

export function SessionsSection({ email }: { email: string }) {
  const sessions = useQuery(sessionsQuery);
  return (
    <Section
      title="Where you are signed in"
      about="End a session you don't recognize, then change your password."
    >
      {sessions.data ? (
        <SessionList sessions={sessions.data.sessions} email={email} />
      ) : sessions.isError ? (
        <LoadProblem failure={sessions.error} retry={sessions.refetch} />
      ) : (
        <Loading what="Loading sessions" className="py-6" />
      )}
    </Section>
  );
}

function SessionList({ sessions, email }: { sessions: Session[]; email: string }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const opener = useRef<HTMLElement>(null);
  const [ending, setEnding] = useState<Session | 'others'>();
  const ids = ending && ending !== 'others' ? [ending.id] : undefined;

  const ask = (what: Session | 'others') => (event: { currentTarget: HTMLElement }) => {
    opener.current = event.currentTarget;
    setEnding(what);
  };

  return (
    <>
      <ul className="grid grid-cols-1 gap-2">
        {sessions.map((session) => (
          <li
            key={session.id}
            className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-line px-4 py-2.5"
          >
            <div className="min-w-0">
              <p className="font-medium">{device(session.userAgent)}</p>
              <p className="text-sm text-soft">
                Last used: <Moment at={session.lastUsedAt} />. Signed in:{' '}
                <Moment at={session.createdAt} />.
              </p>
            </div>
            {session.current ? (
              <p className="text-sm font-medium">This device</p>
            ) : (
              <Button
                look="quiet"
                aria-label={`End the session: ${device(session.userAgent)}`}
                onClick={ask(session)}
              >
                End
              </Button>
            )}
          </li>
        ))}
      </ul>
      {sessions.some(({ current }) => !current) ? (
        <Button look="quiet" className="justify-self-start" onClick={ask('others')}>
          End all others
        </Button>
      ) : (
        <p className="text-sm text-soft">You are not signed in anywhere else.</p>
      )}
      {ending && (
        <PasswordDialog
          title={ending === 'others' ? 'End all other sessions?' : 'End this session?'}
          action={ending === 'others' ? 'End all others' : 'End the session'}
          email={email}
          send={(password) => call(me.endSessions, { body: { password, ids } })}
          onDone={() => {
            void client.invalidateQueries(sessionsQuery);
            announce(ending === 'others' ? 'All other sessions are ended.' : 'Session ended.');
          }}
          onClose={() => setEnding(undefined)}
          opener={opener}
        >
          {ending === 'others'
            ? 'Every device except this one is signed out.'
            : `${device(ending.userAgent)} is signed out.`}
        </PasswordDialog>
      )}
    </>
  );
}
