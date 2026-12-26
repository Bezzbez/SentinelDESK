'use client';

import { Fact } from '@/components/fact';
import type { FindingDetails } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { CalendarX2, FileX2, ListChecks, Map, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { Moment } from '@/components/moment';
import { BackLink } from '@/components/back-link';
import { lastList } from '@/lib/list-address';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Shared } from '@/components/page';
import { PageMissing } from '@/components/page-missing';
import { PageTitle } from '@/components/page-title';
import { RowMenu } from '@/components/row-menu';
import { SeverityName } from '@/components/severity';
import { Button, buttonStyle } from '@/components/ui/button';
import { dayText } from '@/lib/days';
import { assessmentPath, findingsPath, mapPath, taskPath } from '@/lib/paths';
import { useTabTitle } from '@/lib/use-tab-title';
import { sd, tooLate } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { History } from '@/components/history/history';
import { Chain } from './chain';
import { CloseDialog } from './close-dialog';
import { ConfirmFixDialog } from './confirm-dialog';
import { EditFindingDialog } from './edit-finding-dialog';
import { Evidence } from './evidence';
import { Due, FindingOwner } from './finding-parts';
import { FindingSteps } from './finding-steps';
import { PlanDialog } from './plan-dialog';
import { findingHistoryQuery, findingQuery } from '@/queries/findings';
import { Records } from './records';
import { ReopenDialog } from './reopen-dialog';
import { RetestDialog } from './retest-dialog';

export function FindingPage() {
  const { slug: org } = useOrganization();
  const number = Number(useParams<{ number: string }>().number);
  const { data: finding, error, refetch } = useQuery(findingQuery(org, number));
  useTabTitle(error?.status === 404 ? undefined : finding && `${sd(number)} ${finding.title}`);

  // Also when it was here a moment ago: the person may have lost access meanwhile.
  if (error?.status === 404) return <PageMissing />;
  if (finding) return <LoadedFinding finding={finding} />;
  return (
    <>
      <PageTitle className="sr-only">Finding</PageTitle>
      {error ? (
        <LoadProblem failure={error} retry={refetch} />
      ) : (
        <Loading what="Loading the finding" />
      )}
    </>
  );
}

const actions = {
  edit: { name: 'Edit the finding', Icon: Pencil },
  plan: { name: 'Change the plan', Icon: ListChecks },
  close: { name: 'Close without a fix', Icon: FileX2 },
};
type Open = keyof typeof actions | 'retest' | 'confirm' | 'reopen';

function LoadedFinding({ finding }: { finding: FindingDetails }) {
  const { slug: org } = useOrganization();
  const [open, setOpen] = useState<Open>();
  const opener = useRef<HTMLElement>(null);
  const ask = (what: Open, from: HTMLElement | null) => {
    opener.current = from;
    setOpen(what);
  };
  const { number, may, task, planned, daysShort, dueOn, assessment } = finding;
  const possible = [
    ...(may.edit ? (['edit'] as const) : []),
    ...(may.plan && planned ? (['plan'] as const) : []),
    ...(may.closeWithoutFix ? (['close'] as const) : []),
  ];
  const dialog = { finding, opener, onClose: () => setOpen(undefined) };

  return (
    <div className="grid grid-cols-1 gap-6">
      <header className="grid grid-cols-1 gap-3">
        <BackLink href={lastList(findingsPath(org))}>All findings</BackLink>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="grid min-w-0 flex-[1_1_20rem] gap-2">
            <p className="flex flex-wrap gap-x-4">
              <SeverityName severity={finding.severity} />
              <span className="text-soft">{sd(number)}</span>
            </p>
            <PageTitle className="wrap-anywhere">
              <Shared name={`title-${number}`}>
                <span className="inline-block">{finding.title}</span>
              </Shared>
            </PageTitle>
          </div>
          {possible.length > 0 && (
            <RowMenu
              label={`Actions for ${sd(number)}`}
              spelledOut
              possible={possible}
              details={actions}
              onAction={ask}
            />
          )}
        </div>
      </header>

      <FindingSteps
        finding={finding}
        onRetest={(from) => ask('retest', from)}
        onConfirm={(from) => ask('confirm', from)}
        onReopen={(from) => ask('reopen', from)}
      />

      <section aria-labelledby="belongs" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="belongs" className="text-xl">
            Where it belongs
          </h2>
          <Link href={mapPath(org, number)} className={buttonStyle({ look: 'plain' })}>
            <Map aria-hidden="true" className="size-4" />
            See it on the map
          </Link>
        </div>
        <Chain finding={finding} here />
        {may.plan && !planned && (
          <Callout
            action={
              <Button onClick={(event) => ask('plan', event.currentTarget)}>Plan the fix</Button>
            }
          >
            Nobody works on this yet. Plan the fix as a task with an owner and an end date.
          </Callout>
        )}
        {task && daysShort !== null && (
          <Callout
            action={
              may.edit && (
                <div className="flex flex-wrap gap-3">
                  <Link href={taskPath(org, task.id)} className={buttonStyle({ look: 'quiet' })}>
                    Open the task
                  </Link>
                  <Button look="quiet" onClick={(event) => ask('edit', event.currentTarget)}>
                    Change the due date
                  </Button>
                </div>
              )
            }
          >
            <span className="flex items-start gap-2.5">
              <CalendarX2 aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <span>
                It is due on {dayText(dueOn)}, but the task ends on {dayText(task.endsOn)}. That is{' '}
                {tooLate(daysShort)}.
              </span>
            </span>
          </Callout>
        )}
      </section>

      {/* Phones read from top to bottom. Wide screens put the details and the history beside. */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr]">
        <section
          aria-labelledby="details"
          className="grid grid-cols-1 content-start gap-4 lg:col-start-2"
        >
          <h2 id="details" className="text-xl">
            Details
          </h2>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-4 rounded-xl border border-line bg-panel p-5 sm:max-lg:grid-cols-4">
            <Fact name="Owner">
              <FindingOwner owner={finding.owner} />
            </Fact>
            <Fact name="Due">
              <Due finding={finding} />
            </Fact>
            <Fact name="Recorded">
              <Moment at={finding.createdAt} />
            </Fact>
            {finding.asvsRef && <Fact name="ASVS 5.0">{finding.asvsRef}</Fact>}
            {assessment && (
              <Fact name="Assessment">
                <Link
                  href={assessmentPath(org, assessment.id)}
                  className="inline-flex min-h-11 pointer-fine:min-h-6 items-center hover:text-blue hover:underline"
                >
                  {assessment.name}
                </Link>
              </Fact>
            )}
          </dl>
        </section>
        <div className="grid min-w-0 grid-cols-1 content-start gap-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <LongText id="description" title="Description" none="No description.">
            {finding.description}
          </LongText>
          <LongText id="fix" title="How to fix it" none="Nobody has written that down yet.">
            {finding.fix}
          </LongText>
          <section aria-labelledby="retests" className="grid gap-3">
            <h2 id="retests" className="text-xl">
              Retests and decisions
            </h2>
            <Records finding={finding} />
          </section>
          <Evidence finding={finding} />
        </div>
        <History query={findingHistoryQuery(org, number)} />
      </div>

      {open === 'edit' && <EditFindingDialog {...dialog} />}
      {open === 'plan' && <PlanDialog {...dialog} />}
      {open === 'close' && <CloseDialog {...dialog} />}
      {open === 'retest' && <RetestDialog {...dialog} />}
      {open === 'confirm' && <ConfirmFixDialog {...dialog} />}
      {open === 'reopen' && <ReopenDialog {...dialog} />}
    </div>
  );
}

function Callout({ children, action }: { children: ReactNode; action: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-field bg-navy px-5 py-4">
      <div className="min-w-0 flex-[1_1_18rem]">{children}</div>
      {action}
    </div>
  );
}

interface TextProps {
  id: string;
  title: string;
  none: string;
  children: string;
}

function LongText({ id, title, none, children }: TextProps) {
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="text-xl">
        {title}
      </h2>
      <p className="max-w-prose wrap-anywhere whitespace-pre-line">
        {children || <span className="text-soft">{none}</span>}
      </p>
    </section>
  );
}
