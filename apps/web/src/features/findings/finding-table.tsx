import type { Finding, FindingSort } from '@sentineldesk/contracts';
import Link from 'next/link';
import { SeverityName } from '@/components/severity';
import { Cell, Row, Table } from '@/components/ui/table';
import { findingPath } from '@/lib/paths';
import { sortedColumn, type Sorting } from '@/lib/sorting';
import { findingStatus, sd } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { Due, FindingOwner, FixedBy } from './finding-parts';

interface Props {
  findings: Finding[];
  label?: string;
  /** Left out where everything is about one task anyway. */
  withTask?: boolean;
  /** Left out where the order is fixed. */
  sorting?: Sorting<FindingSort>;
}

export function FindingTable({ findings, label = 'Findings', withTask = true, sorting }: Props) {
  const { slug: org } = useOrganization();
  return (
    <Table
      label={label}
      columns={[
        sortedColumn('Severity', 'severity', sorting),
        sortedColumn('Finding', 'title', sorting),
        'Status',
        sortedColumn('Owner', 'owner', sorting),
        sortedColumn('Due', 'dueOn', sorting),
        ...(withTask ? ['Fixed by'] : []),
      ]}
    >
      {findings.map((finding) => (
        <Row key={finding.number}>
          <Cell className="columns:pr-0">
            <SeverityName severity={finding.severity} />
          </Cell>
          <Cell className="py-1.5 columns:min-w-48">
            <Link
              href={findingPath(org, finding.number)}
              className="flex min-h-11 pointer-fine:min-h-9 items-center font-medium wrap-anywhere transition-colors duration-fast hover:text-blue hover:underline rows:min-h-11"
            >
              {finding.title}
            </Link>
            <span className="block pb-1 text-sm wrap-anywhere text-soft">
              {sd(finding.number)}, {finding.system.name}
            </span>
          </Cell>
          <Cell label="Status" className="columns:whitespace-nowrap">
            {findingStatus(finding)}
          </Cell>
          <Cell label="Owner">
            <FindingOwner owner={finding.owner} />
          </Cell>
          <Cell label="Due">
            <Due finding={finding} />
          </Cell>
          {withTask && (
            <Cell label="Fixed by">
              <FixedBy finding={finding} />
            </Cell>
          )}
        </Row>
      ))}
    </Table>
  );
}
