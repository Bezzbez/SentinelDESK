import type { Attention, Finding } from '@sentineldesk/contracts';
import {
  CalendarX2,
  CircleDashed,
  Clock,
  ScanSearch,
  ShieldAlert,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Flag, NoAccess } from '@/components/flag';
import { Lantern } from '@/components/lantern';
import { Shared } from '@/components/page';
import { SeverityName } from '@/components/severity';
import { dayText } from '@/lib/days';
import { buttonStyle } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { findingPath, mapPath, taskPath } from '@/lib/paths';
import { usePrepare } from '@/lib/use-prepare';
import { sd, tooLate } from '@/lib/words';
import { Chain } from '../findings/chain';
import { Due } from '../findings/finding-parts';
import { findingQuery } from '@/queries/findings';
import { useOrganization } from '@/lib/organization';

const why: Record<Attention['why'], { says: string; Icon: LucideIcon }> = {
  critical: { says: 'Still open', Icon: ShieldAlert },
  late: { says: 'Late task', Icon: Clock },
  unplanned: { says: 'Nobody has planned the fix', Icon: CircleDashed },
  retest: { says: 'Waits for a retest', Icon: ScanSearch },
  review: { says: 'Accepted risk, time to look at it again', Icon: CalendarX2 },
};

/** A critical one that passed its retest needs something else than one nobody has fixed (R11). */
const reasonFor = (item: Attention) =>
  item.finding?.awaitsConfirmation && item.why !== 'late'
    ? { says: 'Waits for a second person to confirm the fix', Icon: UserRoundCheck }
    : why[item.why];

interface AttentionProps {
  item: Attention;
  first: boolean;
  /** Draws the dates of a finding that don't fit. */
  gap: (finding: Finding) => ReactNode;
}

/** One thing that needs someone now. */
export function AttentionRow({ item, first, gap }: AttentionProps) {
  const { slug: org } = useOrganization();
  const { says, Icon } = reasonFor(item);
  const finding = item.finding;
  if (first && finding) return <Lead item={item} finding={finding} gap={gap} />;

  if (item.why === 'late') {
    const { task } = item;
    return (
      <Item why={<Flag Icon={Icon}>{says}</Flag>}>
        <Title href={taskPath(org, task.id)}>{task.title}</Title>
        <p className="text-sm wrap-anywhere text-soft">
          {task.project.name}, owned by {task.owner.name}, ended {dayText(task.endsOn)}
        </p>
        {!task.owner.active && (
          <p className="text-sm">
            <NoAccess />
          </p>
        )}
        {finding && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm">
            <SeverityName severity={finding.severity} />
            <Link
              href={findingPath(org, finding.number)}
              className="flex min-h-11 items-center wrap-anywhere hover:text-blue hover:underline pointer-fine:min-h-8"
            >
              It fixes {sd(finding.number)}, {finding.title}
            </Link>
          </p>
        )}
      </Item>
    );
  }
  return (
    <FindingRow finding={item.finding} why={<Flag Icon={Icon}>{says}</Flag>}>
      {gap(item.finding)}
    </FindingRow>
  );
}

interface RowProps {
  finding: Finding;
  why?: ReactNode;
  /** The dates that don't fit, as a picture. */
  children?: ReactNode;
}

export function FindingRow({ finding, why, children }: RowProps) {
  const { slug: org } = useOrganization();
  const { number, title, severity, owner, task, daysShort } = finding;
  const short = task !== null && daysShort !== null;
  return (
    <Item
      why={
        <>
          <SeverityName severity={severity} />
          {why}
        </>
      }
    >
      <Title href={findingPath(org, number)}>{title}</Title>
      <div className="flex flex-wrap gap-x-1.5 text-sm wrap-anywhere text-soft">
        {sd(number)}, owned by {owner.name}
        {!short && finding.status !== 'closed' && (
          <>
            , due <Due finding={finding} />
          </>
        )}
      </div>
      {short && (
        <p className="text-sm wrap-anywhere">
          Due {dayText(finding.dueOn)}, but “{task.title}” ends {dayText(task.endsOn)}:{' '}
          {tooLate(daysShort)}
        </p>
      )}
      {children}
    </Item>
  );
}

function Item({ why, children }: { why: ReactNode; children: ReactNode }) {
  return (
    <li className="grid grid-cols-1 gap-3 px-5 py-3.5 not-first:border-t not-first:border-line">
      <div className="grid min-w-0 gap-0.5">
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm">{why}</div>
        {children}
      </div>
    </li>
  );
}

interface TitleProps {
  href: string;
  lead?: boolean;
  /** The name under which the next page shows it too. */
  shared?: string;
  children: string;
}

const Title = ({ href, lead, shared, children }: TitleProps) => (
  <Link
    href={href}
    className={cn(
      'flex min-h-11 items-center wrap-anywhere pointer-fine:min-h-8 transition-colors duration-150 hover:text-blue hover:underline',
      lead
        ? 'font-head text-[min(1.5rem,9vw)] leading-tight font-semibold sm:text-3xl'
        : 'font-medium',
    )}
  >
    {shared ? (
      <Shared name={shared}>
        <span>{children}</span>
      </Shared>
    ) : (
      children
    )}
  </Link>
);

/** The first thing to do, with everything it belongs to and the way there. */
function Lead({ item, finding, gap }: Omit<AttentionProps, 'first'> & { finding: Finding }) {
  const { slug: org } = useOrganization();
  const { says, Icon } = reasonFor(item);
  const { number, task, owner, daysShort } = finding;
  const late = item.why === 'late' ? item.task : undefined;
  const href = late ? taskPath(org, late.id) : findingPath(org, number);
  return (
    <li {...usePrepare(findingQuery(org, number))}>
      <Lantern className="grid grid-cols-1 gap-6 rounded-t-xl p-5 sm:py-6">
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm">
            <SeverityName severity={finding.severity} />
            <Flag Icon={Icon}>{says}</Flag>
            <span className="flex flex-wrap gap-x-1.5 text-soft">
              {sd(number)}, due <Due finding={finding} />
            </span>
          </div>
          <Title href={href} lead shared={late ? undefined : `title-${number}`}>
            {late ? late.title : finding.title}
          </Title>
          <p className="wrap-anywhere text-soft">
            {late
              ? `${late.project.name}, owned by ${late.owner.name}, ended ${dayText(late.endsOn)}`
              : `Owned by ${owner.name}`}
            {!late && task && `. “${task.title}” ${ending(task)}`}
            {!late && daysShort !== null && `, ${tooLate(daysShort)}`}
          </p>
          {!late && gap(finding)}
          {!(late?.owner ?? owner).active && (
            <p className="text-sm">
              <NoAccess />
            </p>
          )}
        </div>
        <Chain finding={finding} big />
        <div className="flex flex-wrap gap-3">
          <Link href={href} className={buttonStyle({})}>
            {late ? 'Open task' : 'Open finding'}
          </Link>
          {finding.status !== 'closed' && (
            <Link href={mapPath(org, number)} className={buttonStyle({ look: 'quiet' })}>
              See it on the map
            </Link>
          )}
        </div>
      </Lantern>
    </li>
  );
}

const ending = ({ status, late, endsOn }: NonNullable<Finding['task']>) =>
  status === 'done' ? 'is done' : `${late ? 'is late: it ended' : 'ends'} ${dayText(endsOn)}`;
