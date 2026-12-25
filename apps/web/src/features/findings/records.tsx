import type { AssessmentReport } from '@sentineldesk/contracts';
import type { ReactNode } from 'react';
import { CircleCheck, CircleX, FileX2, UserRoundCheck, UserRoundX } from 'lucide-react';
import { Moment } from '@/components/moment';
import { Flag } from '@/components/flag';
import { dayText } from '@/lib/days';
import { closureName, sd } from '@/lib/words';
import { EvidenceLink } from './evidence';

interface Props {
  finding: Pick<
    AssessmentReport['findings'][number],
    'retests' | 'closures' | 'evidence' | 'cycle'
  >;
  /** How to show a time. A report uses the whole date. */
  time?: (iso: string) => ReactNode;
}

/** Every retest and every decision to close without a fix, newest first. None is ever changed. */
export function Records({
  finding: { retests, closures, evidence, cycle },
  time = (iso) => <Moment at={iso} />,
}: Props) {
  const rows = [
    ...retests.map((retest) => ({ ...retest, what: 'retest' as const })),
    ...closures.map((closure) => ({ ...closure, what: 'closure' as const })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  if (!rows.length) return <p className="text-soft">Nobody has retested it yet.</p>;
  return (
    <ol className="rounded-xl border border-line bg-panel print:rounded-none">
      {rows.map((row) => (
        <li
          key={row.id}
          className="grid gap-1 px-5 py-3.5 leading-snug wrap-anywhere not-first:border-t not-first:border-line"
        >
          {row.what === 'retest' ? (
            <>
              <Flag Icon={row.result === 'passed' ? CircleCheck : CircleX}>
                Retest {row.result}
              </Flag>
              <p className="whitespace-pre-line">{row.notes}</p>
              {row.evidenceUrl ? (
                <p>
                  <EvidenceLink url={row.evidenceUrl} />
                </p>
              ) : (
                evidence === null && (
                  <p className="text-sm text-soft">You can&apos;t see its evidence.</p>
                )
              )}
              <p className="text-sm text-soft">
                Tested by {row.tester.name}, {time(row.at)}
                {row.cycle < cycle && ', before it was reopened'}
              </p>
              {row.confirmation && (
                <div className="mt-1.5 grid gap-1 border-l-2 border-field pl-4">
                  <Flag Icon={row.confirmation.confirmed ? UserRoundCheck : UserRoundX}>
                    {row.confirmation.confirmed ? 'Confirmed by a second person' : 'Sent back'}
                  </Flag>
                  {row.confirmation.notes && (
                    <p className="whitespace-pre-line">{row.confirmation.notes}</p>
                  )}
                  <p className="text-sm text-soft">
                    Decided by {row.confirmation.by.name}, {time(row.confirmation.at)}
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              <Flag Icon={FileX2}>Closed without a fix: {closureName[row.kind].toLowerCase()}</Flag>
              <p className="whitespace-pre-line">{row.reason}</p>
              {row.kind === 'duplicate' && (
                <p>
                  {row.duplicateOf === null
                    ? 'It repeats a finding that you can’t see.'
                    : `It repeats ${sd(row.duplicateOf)}.`}
                </p>
              )}
              {row.reviewOn && <p>To be looked at again on {dayText(row.reviewOn)}.</p>}
              <p className="text-sm text-soft">
                Decided by {row.approver.name}, {time(row.at)}
                {row.cycle < cycle && ', before it was reopened'}
              </p>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
