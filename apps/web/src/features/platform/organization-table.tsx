import type { PlatformOrganization } from '@sentineldesk/contracts';
import { CirclePause, CirclePlay, Hourglass, MailPlus } from 'lucide-react';
import { Moment } from '@/components/moment';
import { RowMenu } from '@/components/row-menu';
import { Suspended } from '@/components/suspended';
import { Cell, Row, Table } from '@/components/ui/table';
import { actionsIn, stateOf, type Action, type State } from './state';

const details = {
  invite: { name: 'Send the invitation again', Icon: MailPlus },
  suspend: { name: 'Suspend', Icon: CirclePause },
  restore: { name: 'Restore', Icon: CirclePlay },
};

interface Props {
  organizations: PlatformOrganization[];
  onAction: (
    organization: PlatformOrganization,
    action: Action,
    trigger: HTMLElement | null,
  ) => void;
}

export function OrganizationTable({ organizations, onAction }: Props) {
  return (
    <Table label="Organizations" columns={['Name', 'Address', 'Created', 'State', 'Actions']}>
      {organizations.map((organization) => {
        const state = stateOf(organization);
        return (
          <Row key={organization.id}>
            <Cell className="font-medium wrap-anywhere">{organization.name}</Cell>
            <Cell label="Address" className="wrap-anywhere">
              {organization.slug}
            </Cell>
            <Cell label="Created" className="columns:whitespace-nowrap">
              <Moment at={organization.createdAt} />
            </Cell>
            <Cell label="State">
              <StateWords state={state} />
            </Cell>
            <Cell className="w-0 rows:ml-auto rows:w-auto rows:basis-auto max-sm:basis-full max-sm:pt-2">
              <RowMenu
                label={`Actions for ${organization.name}`}
                possible={actionsIn[state]}
                details={details}
                onAction={(action, trigger) => onAction(organization, action, trigger)}
              />
            </Cell>
          </Row>
        );
      })}
    </Table>
  );
}

function StateWords({ state }: { state: State }) {
  if (state === 'suspended') return <Suspended />;
  if (state === 'active') return 'Active';
  return (
    <span className="font-medium sm:whitespace-nowrap">
      <Hourglass aria-hidden="true" className="-mt-0.5 mr-1.5 inline size-4" />
      Waiting for its first admin
    </span>
  );
}
