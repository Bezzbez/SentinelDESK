'use client';

import { assessments, type AssessmentDetails } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, FileText, Pencil, Play, Plus, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { useAnnounce } from '@/components/announcer';
import { BackLink } from '@/components/back-link';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageMissing } from '@/components/page-missing';
import { PageTitle } from '@/components/page-title';
import { RowMenu } from '@/components/row-menu';
import { NotActive } from '@/components/suspended';
import { Button, buttonStyle } from '@/components/ui/button';
import { call } from '@/lib/api';
import { dayText } from '@/lib/days';
import { assessmentsPath, reportPath } from '@/lib/paths';
import { useTabTitle } from '@/lib/use-tab-title';
import { assessmentStatusName, count } from '@/lib/words';
import { LinkedFindings } from '../findings/linked-findings';
import { NewFindingDialog } from '../findings/new-finding-dialog';
import { assessmentQuery, putAssessment } from '../findings/queries';
import { refreshWork } from '../projects/queries';
import { useOrganization } from '../shell/organization';
import { EditAssessmentDialog } from './edit-assessment-dialog';
import { ParticipantsDialog } from './participants-dialog';

export function AssessmentPage() {
  const { slug: org } = useOrganization();
  const { id } = useParams<{ id: string }>();
  const { data, error, refetch } = useQuery(assessmentQuery(org, id));
  useTabTitle(error?.status === 404 ? undefined : data?.name);

  // Also when it was here a moment ago: the person may have been taken out meanwhile.
  if (error?.status === 404) return <PageMissing />;
  if (data) return <LoadedAssessment assessment={data} />;
  return (
    <>
      <PageTitle className="sr-only">Assessment</PageTitle>
      {error ? (
        <LoadProblem failure={error} retry={refetch} />
      ) : (
        <Loading what="Loading the assessment" />
      )}
    </>
  );
}

const actions = {
  edit: { name: 'Edit the assessment', Icon: Pencil },
  people: { name: 'Change who takes part', Icon: UsersRound },
  active: { name: 'Start the assessment', Icon: Play },
  completed: { name: 'Complete the assessment', Icon: CircleCheck },
};
type Action = keyof typeof actions;

const about = {
  draft: 'Nothing has started. Findings can be recorded once a manager starts it.',
  active: 'Findings can be recorded.',
  completed: 'This assessment is over and stays as it is. Its findings can still be fixed.',
};

function LoadedAssessment({ assessment }: { assessment: AssessmentDetails }) {
  const { slug: org } = useOrganization();
  const [open, setOpen] = useState<Action | 'finding'>();
  const opener = useRef<HTMLElement>(null);
  const ask = (what: Action | 'finding', from: HTMLElement | null) => {
    opener.current = from;
    setOpen(what);
  };
  const { id, name, status, may, systems, participants } = assessment;
  const dialog = { assessment, opener, onClose: () => setOpen(undefined) };
  const possible: Action[] = [
    ...(status === 'completed' ? [] : (['edit'] as const)),
    'people',
    ...(status === 'active' ? (['completed'] as const) : []),
  ];

  return (
    <div className="grid grid-cols-1 gap-6">
      <header className="grid gap-3">
        <BackLink href={assessmentsPath(org)}>All assessments</BackLink>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <PageTitle className="min-w-0 flex-[1_1_20rem] wrap-anywhere">{name}</PageTitle>
          <div className="flex flex-wrap gap-3">
            {may.manage && (
              <RowMenu
                label={`Actions for ${name}`}
                spelledOut
                possible={possible}
                details={actions}
                onAction={ask}
              />
            )}
            {may.report && (
              <Link href={reportPath(org, id)} className={buttonStyle({ look: 'quiet' })}>
                <FileText aria-hidden="true" className="size-5" />
                Report
              </Link>
            )}
            {may.manage && status === 'draft' && (
              <Button onClick={(event) => ask('active', event.currentTarget)}>
                <Play aria-hidden="true" className="size-5" />
                Start
              </Button>
            )}
            {may.addFinding && (
              <Button onClick={(event) => ask('finding', event.currentTarget)}>
                <Plus aria-hidden="true" className="size-5" />
                New finding
              </Button>
            )}
          </div>
        </div>
      </header>

      <section aria-label="Status" className="lit grid gap-5 rounded-xl p-5">
        <p>
          <span className="font-semibold">{assessmentStatusName[status]}.</span>{' '}
          <span className="text-soft">{about[status]}</span>
        </p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Fact name="Starts">{dayText(assessment.startsOn)}</Fact>
          <Fact name="Ends">{dayText(assessment.endsOn)}</Fact>
          <Fact name="Authorized by">
            {assessment.authorizedBy || <span className="text-soft">Not written down yet</span>}
          </Fact>
          <Fact name="Open findings">
            {assessment.findings.open} of {assessment.findings.total}
          </Fact>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Scope">
          {assessment.scope ? (
            <p className="whitespace-pre-line">{assessment.scope}</p>
          ) : (
            <p className="text-soft">Not written down yet.</p>
          )}
          {assessment.authorizationNote && (
            <p className="border-t border-line pt-3 whitespace-pre-line">
              <span className="block text-sm text-soft">About the authorization</span>
              {assessment.authorizationNote}
            </p>
          )}
        </Panel>
        <Panel title="Systems and people">
          <p>
            <span className="block text-sm text-soft">{count(systems.length, 'system')}</span>
            {systems.map((system) => system.name).join(', ') || 'None yet'}
          </p>
          <div>
            <p className="text-sm text-soft">
              {count(participants.length, 'person takes', 'people take')} part
            </p>
            <ul>
              {participants.map((person) => (
                <li key={person.id} className="flex flex-wrap gap-x-3">
                  {person.name}
                  {!person.active && <NotActive />}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>

      <LinkedFindings
        filters={{ assessment: id }}
        title="Findings"
        none={
          status === 'draft'
            ? 'Findings can be recorded once the assessment has started.'
            : 'No findings are recorded.'
        }
      />

      {open === 'edit' && <EditAssessmentDialog {...dialog} />}
      {open === 'people' && <ParticipantsDialog {...dialog} />}
      {(open === 'active' || open === 'completed') && (
        <StatusDialog to={open} onEdit={() => setOpen('edit')} {...dialog} />
      )}
      {open === 'finding' && (
        <NewFindingDialog assessments={[assessment]} opener={opener} onClose={dialog.onClose} />
      )}
    </div>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-soft">{name}</dt>
      <dd className="font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="grid min-w-0 content-start gap-3 rounded-xl border border-line bg-panel p-5 wrap-anywhere"
    >
      <h2 className="text-xl">{title}</h2>
      {children}
    </section>
  );
}

interface StatusProps {
  assessment: AssessmentDetails;
  to: 'active' | 'completed';
  opener: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onEdit: () => void;
}

function StatusDialog({ assessment, to, opener, onClose, onEdit }: StatusProps) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { id, name, version, findings } = assessment;
  const start = to === 'active';
  const missing = [
    !assessment.scope && 'the scope',
    !assessment.authorizedBy && 'who authorized it',
    !assessment.systems.length && 'a system',
  ].filter((what) => what !== false);
  return (
    <ConfirmDialog
      title={start ? `Start ${name}?` : `Complete ${name}?`}
      action={actions[to].name}
      look={start ? 'main' : 'firm'}
      instead={
        start && missing.length ? <Button onClick={onEdit}>{actions.edit.name}</Button> : undefined
      }
      send={() =>
        call(assessments.changeStatus, { params: { org, id }, body: { status: to, version } })
      }
      onDone={(saved) => {
        putAssessment(client, org, saved);
        announce(start ? `${name} has started.` : `${name} is completed.`);
      }}
      onFailure={() => void refreshWork(client, org)}
      opener={opener}
      onClose={onClose}
    >
      {start && missing.length ? (
        <p>
          <span className="font-medium text-ink">Still missing: {missing.join(', ')}.</span> Write
          that down first, so that it is clear what may be tested and who allowed it.
        </p>
      ) : start ? (
        <p>
          It needs a written scope, the name of the person who authorized it, and at least one
          system. After that, everyone who takes part can record findings.
        </p>
      ) : (
        <>
          <p className="font-medium text-ink">
            {count(findings.open, 'finding is', 'findings are')} still open.
          </p>
          <p>
            No more findings can be recorded, and the assessment cannot be opened again. Its
            findings can still be fixed and retested.
          </p>
        </>
      )}
    </ConfirmDialog>
  );
}
