import type { Member, MemberSort } from '@sentineldesk/contracts';
import { Moment } from '@/components/moment';
import { Avatar } from '@/components/avatar';
import { Suspended } from '@/components/suspended';
import { Cell, Row, Table } from '@/components/ui/table';
import { roleName } from '@/lib/format';
import { sortedColumn, type Sorting } from '@/lib/sorting';
import { useOrganization } from '../shell/organization';
import type { MemberAction } from './member-dialog';
import { MemberMenu } from './member-menu';

interface Props {
  members: Member[];
  sorting: Sorting<MemberSort>;
  onAction: (member: Member, action: MemberAction, trigger: HTMLElement | null) => void;
}

export function MembersTable({ members, sorting, onAction }: Props) {
  const { role, membershipId } = useOrganization();
  // The API sends the details only to people who may see them.
  const detailed = members.some(({ status }) => status !== undefined);
  const admin = role === 'admin';
  const columns = [
    sortedColumn('Name', 'name', sorting),
    sortedColumn('Role', 'role', sorting),
    ...(detailed ? [sortedColumn('Last sign-in', 'lastSeen', sorting), 'Status'] : []),
    ...(admin ? ['Actions'] : []),
  ];

  return (
    <Table label="Members" columns={columns}>
      {members.map((member) => (
        <Row key={member.id}>
          <Cell>
            <div className="flex items-center gap-3">
              <Avatar name={member.name} />
              <div className="min-w-0 leading-snug">
                <span className="font-medium wrap-anywhere">{member.name}</span>
                {member.id === membershipId && <span className="text-soft"> (you)</span>}
                {member.email && (
                  <span className="block text-xs wrap-anywhere text-soft">{member.email}</span>
                )}
              </div>
            </div>
          </Cell>
          <Cell label="Role">{roleName[member.role]}</Cell>
          {detailed && (
            <>
              <Cell label="Last sign-in" className="columns:whitespace-nowrap">
                {member.status === 'suspended' ? (
                  'Not shown'
                ) : member.lastSeenAt ? (
                  <Moment at={member.lastSeenAt} />
                ) : (
                  'Never'
                )}
              </Cell>
              <Cell label="Status">{member.status === 'suspended' ? <Suspended /> : 'Active'}</Cell>
            </>
          )}
          {admin && (
            <Cell className="w-0 rows:ml-auto rows:w-auto rows:basis-auto max-sm:basis-full max-sm:pt-2">
              {member.id !== membershipId && (
                <MemberMenu
                  member={member}
                  onAction={(action, trigger) => onAction(member, action, trigger)}
                />
              )}
            </Cell>
          )}
        </Row>
      ))}
    </Table>
  );
}
