'use client';

import {
  findings,
  FindingStatus,
  type FindingDetails,
  type InvolvementRole,
} from '@sentineldesk/contracts';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAnnounce } from '@/components/announcer';
import { Steps } from '@/components/steps';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { clash } from '@/lib/use-api-form';
import { useOneStep } from '@/lib/use-one-step';
import { clashWords, closureName, findingStatusName } from '@/lib/words';
import { useFindingForm } from '@/queries/findings';

/** R5, in words for the person it is about. */
const because: Record<InvolvementRole, string> = {
  owner: 'You owned this finding, so someone else has to retest the fix.',
  task_owner: 'You owned the task that fixes this, so someone else has to retest it.',
  sender: 'You sent this fix to retest, so someone else has to do it.',
};

interface Props {
  finding: FindingDetails;
  onRetest: (opener: HTMLElement) => void;
  onConfirm: (opener: HTMLElement) => void;
  onReopen: (opener: HTMLElement) => void;
}

/** Where the finding is, and what this person can do next. */
export function FindingSteps({ finding, onRetest, onConfirm, onReopen }: Props) {
  const { status, may, involvedAs, owner } = finding;
  const { put, params, version, onFailure } = useFindingForm(finding);
  const announce = useAnnounce();
  const { section, resting, step } = useOneStep(status);
  const advance = useMutation({
    mutationFn: (next: 'in_progress' | 'retest') =>
      call(findings.advance, { params, body: { status: next, version } }),
    onSuccess: (saved) => {
      put(saved);
      announce(
        saved.status === 'retest'
          ? 'Sent to retest. The people who can test it are told.'
          : 'The fix is in progress.',
      );
    },
    onError: onFailure,
  });
  const problem = advance.error?.code === clash ? clashWords('finding') : advance.error?.message;

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label="Status"
      className="lit grid gap-5 rounded-xl p-5"
    >
      <Steps steps={FindingStatus.options} names={findingStatusName} current={status} />
      <Problem>{problem}</Problem>
      {status === 'closed' ? (
        <Step says={closedWords(finding)}>
          {may.reopen && (
            <Button
              look="quiet"
              resting={resting}
              onClick={(event) => onReopen(event.currentTarget)}
            >
              Reopen the finding
            </Button>
          )}
        </Step>
      ) : finding.awaitsConfirmation ? (
        <Step
          says={
            may.confirm
              ? 'It passed its retest. Check the evidence, then confirm the fix or send it back.'
              : 'It passed its retest. An admin or manager who had no part in the fix or the test has to confirm it.'
          }
        >
          {may.confirm && (
            <Button resting={resting} onClick={(event) => onConfirm(event.currentTarget)}>
              Review the fix
            </Button>
          )}
        </Step>
      ) : status === 'retest' ? (
        <Step
          says={
            may.retest
              ? 'The fix is ready. Check whether the problem is gone.'
              : involvedAs
                ? because[involvedAs]
                : 'This waits for a retest by someone who takes part in the assessment, a manager or an admin.'
          }
        >
          {may.retest && (
            <Button resting={resting} onClick={(event) => onRetest(event.currentTarget)}>
              Record a retest
            </Button>
          )}
        </Step>
      ) : (
        <Step
          says={
            may.advance
              ? status === 'open'
                ? 'Start when someone works on the fix.'
                : 'Send it to retest when the fix is ready. Someone else then checks it.'
              : `Only ${owner.name}, a manager or an admin can move this finding forward.`
          }
        >
          {may.advance && (
            <Button
              busy={advance.isPending}
              resting={resting}
              onClick={() =>
                step(() => advance.mutate(status === 'open' ? 'in_progress' : 'retest'))
              }
            >
              {status === 'open' ? 'Start the fix' : 'Send to retest'}
            </Button>
          )}
        </Step>
      )}
    </section>
  );
}

function closedWords({ cycle, closures, retests }: FindingDetails): string {
  const closure = closures.find((one) => one.cycle === cycle);
  if (closure)
    return `Closed without a fix by ${closure.approver.name}: ${closureName[closure.kind].toLowerCase()}.`;
  const passed = retests.find((one) => one.cycle === cycle && one.result === 'passed');
  if (!passed) return 'Closed.';
  const second = passed.confirmation && ` ${passed.confirmation.by.name} confirmed it.`;
  return `Fixed. ${passed.tester.name} retested it.${second ?? ''}`;
}

function Step({ says, children }: { says: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <p className="min-w-0 flex-[1_1_16rem] wrap-anywhere text-soft">{says}</p>
      {children}
    </div>
  );
}
