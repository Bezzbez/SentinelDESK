import type { Attention, Finding } from '@sentineldesk/contracts';
import {
  CalendarX2,
  CircleDashed,
  Clock,
  ScanSearch,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Flag, NoAccess } from '@/components/flag';
import { SeverityName } from '@/components/severity';
import { dayText } from '@/lib/days';
import { findingPath, taskPath } from '@/lib/paths';
import { count, sd } from '@/lib/words';
import { Chain } from '../findings/chain';
import { Due } from '../findings/finding-parts';
import { useOrganization } from '../shell/organization';

const why: Record<Attention['why'], { says: string; Icon: LucideIcon }> = {
  critical: { says: 'Critical and still open', Icon: ShieldAlert },
  late: { says: 'Late task', Icon: Clock },
  unplanned: { says: 'Nobody has planned the fix', Icon: CircleDashed },
  retest: { says: 'Waits for a retest', Icon: ScanSearch },
  review: { says: 'Accepted risk, time to look at it again', Icon: CalendarX2 },
};

/** One thing that needs someone now. The first one also shows everything it belongs to. */
export function AttentionRow({ item, first }: { item: Attention; first: boolean }) {
  const { slug: org } = useOrganization();
  const { says, Icon } = why[item.why];
  const finding = item.finding;
  const chain = first && finding && <Chain finding={finding} />;

  if (item.why === 'late') {
    const { task } = item;
    return (
      <Item why={<Flag Icon={Icon}>{says}</Flag>} chain={chain}>
        <Title href={taskPath(org, task.id)}>{task.title}</Title>
        <p className="text-sm wrap-anywhere text-soft">
          {task.project.name}, owned by {task.owner.name}, ended {dayText(task.endsOn)}
        </p>
        {!task.owner.active && (
          <p className="text-sm">
            <NoAccess />
          </p>
        )}
        {finding && !chain && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm">
            <SeverityName severity={finding.severity} />
            <Link
              href={findingPath(org, finding.number)}
              className="flex min-h-11 items-center wrap-anywhere hover:text-blue hover:underline"
            >
              It fixes {sd(finding.number)}, {finding.title}
            </Link>
          </p>
        )}
      </Item>
    );
  }
  return <FindingRow finding={item.finding} why={<Flag Icon={Icon}>{says}</Flag>} chain={chain} />;
}

interface RowProps {
  finding: Finding;
  why?: ReactNode;
  chain?: ReactNode;
}

export function FindingRow({ finding, why, chain }: RowProps) {
  const { slug: org } = useOrganization();
  const { number, title, severity, owner, task, daysShort } = finding;
  return (
    <Item
      why={
        <>
          <SeverityName severity={severity} />
          {why}
        </>
      }
      chain={chain}
    >
      <Title href={findingPath(org, number)}>{title}</Title>
      <p className="text-sm wrap-anywhere text-soft">
        {sd(number)}, owned by {owner.name}
      </p>
      {task && daysShort !== null && !chain ? (
        <p className="text-sm wrap-anywhere">
          Due {dayText(finding.dueOn)}, but “{task.title}” ends {dayText(task.endsOn)}:{' '}
          {count(daysShort, 'day')} too late
        </p>
      ) : (
        finding.status !== 'closed' && (
          <div className="flex gap-1.5 text-sm">
            <span className="text-soft">Due</span> <Due finding={finding} />
          </div>
        )
      )}
    </Item>
  );
}

function Item({ why, chain, children }: { why: ReactNode; chain: ReactNode; children: ReactNode }) {
  return (
    <li className="grid grid-cols-1 gap-3 px-5 py-3.5 not-first:border-t not-first:border-line">
      <div className="grid min-w-0 gap-0.5">
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm">{why}</div>
        {children}
      </div>
      {chain}
    </li>
  );
}

const Title = ({ href, children }: { href: string; children: string }) => (
  <Link
    href={href}
    className="flex min-h-11 items-center font-medium wrap-anywhere transition-colors duration-150 hover:text-blue hover:underline"
  >
    {children}
  </Link>
);
