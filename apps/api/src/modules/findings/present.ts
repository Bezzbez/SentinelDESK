import type { AssessmentReport, FindingDetails } from '@sentineldesk/contracts';
import { toDay } from '../../core/dates';
import { can } from '../../core/permissions';
import { type Context } from '../projects/access';
import { findingsVisibleTo, type OpenFinding } from '../links/access';
import { presentFindings } from '../links/present';
import { involvedAs, othersOf, seesEvidence, whatMay } from '../links/rules';
import { today } from '../tasks/service';
import type { FullRow } from './repository';

type Reported = AssessmentReport['findings'][number];
type Named = { id: string; user: { name: string } };
const nameOf = ({ id, user }: Named) => ({ id, name: user.name });

/** Everything recorded about these findings. `evidence` says which of them show theirs. */
export async function presentRecords(
  c: Context,
  caller: OpenFinding['caller'],
  rows: FullRow[],
  evidence: (row: FullRow) => boolean,
): Promise<(Reported & { version: number })[]> {
  const short = await presentFindings(c, caller, rows, await today(c));
  const duplicates = await c.tenant.finding.findMany({
    where: {
      AND: [
        {
          organizationId: c.organization.id,
          number: {
            in: rows.flatMap((row) => row.closures.flatMap((of) => of.duplicateOf?.number ?? [])),
          },
        },
        findingsVisibleTo(caller),
      ],
    },
    select: { number: true },
  });
  const seen = new Set(duplicates.map(({ number }) => number));

  return rows.map((row, index) => {
    const shown = evidence(row);
    return {
      ...short[index]!,
      description: row.description,
      fix: row.fix,
      asvsRef: row.asvsRef,
      cycle: row.cycle,
      needsSecondPerson: row.needsSecondPerson,
      createdAt: row.createdAt.toISOString(),
      retests: row.retests.map((retest) => ({
        id: retest.id,
        cycle: retest.cycle,
        tester: nameOf(retest.tester),
        result: retest.result,
        notes: retest.notes,
        evidenceUrl: shown ? retest.evidenceUrl : null,
        severity: retest.severityAtTest,
        at: retest.at.toISOString(),
        confirmation: retest.confirmation && {
          by: nameOf(retest.confirmation.confirmer),
          confirmed: retest.confirmation.confirmed,
          notes: retest.confirmation.notes,
          at: retest.confirmation.at.toISOString(),
        },
      })),
      closures: row.closures.map((closure) => ({
        id: closure.id,
        cycle: closure.cycle,
        kind: closure.kind,
        reason: closure.reason,
        approver: nameOf(closure.approver),
        duplicateOf:
          closure.duplicateOf && seen.has(closure.duplicateOf.number)
            ? closure.duplicateOf.number
            : null,
        reviewOn: closure.reviewOn && toDay(closure.reviewOn),
        at: closure.at.toISOString(),
      })),
      evidence: shown
        ? row.evidence.map((link) => ({
            id: link.id,
            label: link.label,
            url: link.url,
            note: link.note,
            addedBy: nameOf(link.addedBy),
            at: link.createdAt.toISOString(),
            removable: can(caller.role, 'finding.manage') || link.addedById === caller.id,
          }))
        : null,
    };
  });
}

export async function presentDetails(
  c: Context,
  opened: OpenFinding,
  row: FullRow,
): Promise<FindingDetails> {
  const [record] = await presentRecords(c, opened.caller, [row], () => seesEvidence(opened));
  const others = await othersOf(c, row);
  return {
    ...record!,
    taskAlsoFixes: opened.is.seesTask ? others : [],
    may: whatMay(opened, others.length),
    involvedAs: row.status === 'closed' ? null : involvedAs(opened),
  };
}
