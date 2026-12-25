import type { Finding } from '@sentineldesk/contracts';
import Link from 'next/link';
import { SeverityName } from '@/components/severity';
import { Cell, Row, Table } from '@/components/ui/table';
import { findingPath } from '@/lib/paths';
import { findingStatusName, sd } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { Due, FindingOwner, FixedBy } from './finding-parts';

interface Props {
  findings: Finding[];
  label?: string;
  /** Left out where everything is about one task anyway. */
  withTask?: boolean;
}

export function FindingTable({ findings, label = 'Findings', withTask = true }: Props) {
  const { slug: org } = useOrganization();
  return (
    <Table
      label={label}
      columns={['Severity', 'Finding', 'Status', 'Owner', 'Due', ...(withTask ? ['Fixed by'] : [])]}
    >
      {findings.map((finding) => (
        <Row key={finding.number}>
          <Cell className="wide:pr-0">
            <SeverityName severity={finding.severity} />
          </Cell>
          <Cell className="py-1.5 wide:min-w-48">
            <Link
              href={findingPath(org, finding.number)}
              className="flex min-h-9 items-center font-medium wrap-anywhere transition-colors duration-150 hover:text-blue hover:underline max-wide:min-h-11"
            >
              {finding.title}
            </Link>
            <span className="block pb-1 text-sm wrap-anywhere text-soft">
              {sd(finding.number)}, {finding.system.name}
            </span>
          </Cell>
          <Cell label="Status" className="wide:whitespace-nowrap">
            {findingStatusName[finding.status]}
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
