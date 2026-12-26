'use client';

import { organizations, type Leaving } from '@sentineldesk/contracts';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { call } from '@/lib/api';
import { forgetDrafts } from '@/lib/drafts';
import { findingPath, peoplePath, projectPath, taskPath } from '@/lib/paths';
import { sd } from '@/lib/words';
import { Section } from '@/components/section';
import { useOrganization } from '@/lib/organization';

const leavingQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'leaving'],
    queryFn: () => call(organizations.leaving, { params: { org } }),
  });

export function LeaveSection() {
  const { slug: org, name } = useOrganization();
  const leaving = useQuery(leavingQuery(org));
  return (
    <Section
      title="Leave this organization"
      about="You lose access at once. Your name stays on the work you did here, and your account and other organizations stay as they are."
    >
      {leaving.data ? (
        <Leave org={org} name={name} left={leaving.data} />
      ) : leaving.isError ? (
        <LoadProblem failure={leaving.error} retry={leaving.refetch} />
      ) : (
        <Loading what="Checking what you own here" />
      )}
    </Section>
  );
}

function Leave({ org, name, left }: { org: string; name: string; left: Leaving }) {
  const { membershipId } = useOrganization();
  const client = useQueryClient();
  const router = useRouter();
  const announce = useAnnounce();
  const button = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState(false);
  const { projects, tasks, findings, hidden } = left;

  if (left.lastAdmin)
    return (
      <p>
        You are the only active admin, and an organization needs one.{' '}
        <Link href={peoplePath(org)} className="text-blue underline">
          Make someone else an admin
        </Link>{' '}
        first.
      </p>
    );
  if (projects.length || tasks.length || findings.length || hidden)
    return <HandOver org={org} left={left} />;

  return (
    <>
      <Button
        ref={button}
        look="quiet"
        onClick={() => setAsking(true)}
        className="justify-self-start"
      >
        Leave the organization
      </Button>
      {asking && (
        <ConfirmDialog
          title={`Leave ${name}?`}
          action="Leave"
          held
          send={() => call(organizations.leave, { params: { org } })}
          onDone={() => {
            // Nothing of this organization may stay in memory.
            client.clear();
            forgetDrafts(membershipId);
            announce(`You left ${name}.`);
            router.replace('/');
          }}
          // Someone may have given them work, or taken the last other admin away, meanwhile.
          onFailure={() => void client.invalidateQueries(leavingQuery(org))}
          onClose={() => setAsking(false)}
          opener={button}
        >
          <p>You lose access to its projects, tasks and findings at once.</p>
          <p>
            You can&apos;t undo this yourself. To come back, an admin has to send you a new
            invitation.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

interface HandOverProps {
  org: string;
  left: Leaving;
}

function HandOver({ org, left: { projects, tasks, findings, more, hidden } }: HandOverProps) {
  const { role } = useOrganization();
  const work = [
    ...projects.map(({ slug, name }) => ({
      href: projectPath(org, slug),
      kind: 'Project you lead',
      name,
    })),
    ...tasks.map(({ id, title }) => ({ href: taskPath(org, id), kind: 'Task', name: title })),
    ...findings.map(({ number, title }) => ({
      href: findingPath(org, number),
      kind: `Finding ${sd(number)}`,
      name: title,
    })),
  ];
  return (
    <div className="grid gap-3">
      {work.length > 0 && (
        <>
          <p>
            Your work needs a new owner before you can leave.{' '}
            {role === 'member'
              ? 'Ask a manager or an admin to give it to someone else.'
              : 'Give it to someone else first.'}
          </p>
          <ul aria-label="Work that needs a new owner" className="grid gap-2">
            {work.map(({ href, kind, name }) => (
              <li key={href} className="leading-snug wrap-anywhere">
                <span className="block text-sm text-soft">{kind}</span>
                <Link
                  href={href}
                  className="inline-flex min-h-11 items-center text-blue underline pointer-fine:min-h-6"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
          {more > 0 && <p className="text-soft">And {more} more.</p>}
        </>
      )}
      {hidden && (
        <p>You also own work that you can no longer see. Ask an admin to give it to someone.</p>
      )}
    </div>
  );
}
