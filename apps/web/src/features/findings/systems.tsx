'use client';

import { Environment, SystemKind, systems, type System } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { Empty } from '@/components/empty';
import { FormDialog } from '@/components/form-dialog';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { Cell, Row, Table } from '@/components/ui/table';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { environmentName, systemKindName } from '@/lib/words';
import { refreshWork } from '@/queries/work';
import { useOrganization } from '@/lib/organization';
import { FindingsHeader } from './findings-header';
import { systemsQuery } from '@/queries/findings';

/** What may be tested. Only a name is kept here: the app never contacts a system. */
export function Systems() {
  const { slug: org } = useOrganization();
  const { data, error, refetch } = useQuery(systemsQuery(org));
  const [open, setOpen] = useState<System | 'new'>();
  const opener = useRef<HTMLElement>(null);
  const ask = (what: System | 'new', from: HTMLElement) => {
    opener.current = from;
    setOpen(what);
  };
  const dialog = { opener, onClose: () => setOpen(undefined) };

  return (
    <div className="grid grid-cols-1 gap-6">
      <FindingsHeader current="systems">
        {data && (
          <Button onClick={(event) => ask('new', event.currentTarget)}>
            <Plus aria-hidden="true" className="size-5" />
            New system
          </Button>
        )}
      </FindingsHeader>
      <Handoff loading={<LoadingRows what="Loading systems" />} failure={error} retry={refetch}>
        {data &&
          (data.systems.length ? (
            <Table label="Systems" columns={['System', 'Kind', 'Environment', 'Actions']}>
              {data.systems.map((system) => (
                <Row key={system.id}>
                  <Cell className="font-medium wrap-anywhere columns:w-2/5">{system.name}</Cell>
                  <Cell label="Kind">{systemKindName[system.kind]}</Cell>
                  <Cell label="Environment">{environmentName[system.environment]}</Cell>
                  <Cell className="w-0 rows:ml-auto rows:w-auto rows:basis-auto max-sm:basis-full max-sm:pt-2">
                    <Button
                      look="quiet"
                      className="px-4"
                      aria-label={`Edit ${system.name}`}
                      onClick={(event) => ask(system, event.currentTarget)}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                      Edit
                    </Button>
                  </Cell>
                </Row>
              ))}
            </Table>
          ) : (
            <Empty title="No systems yet">
              Add the apps and services that your assessments test. SentinelDesk only keeps their
              names and never connects to them.
            </Empty>
          ))}
      </Handoff>
      {open && (
        <SystemDialog
          key={open === 'new' ? 'new' : open.id}
          system={open === 'new' ? undefined : open}
          {...dialog}
        />
      )}
    </div>
  );
}

interface Props {
  system: System | undefined;
  opener: FocusTarget;
  onClose: () => void;
}

const valuesOf = ({ name, kind, environment }: System) => ({ name, kind, environment });

function SystemDialog({ system, opener, onClose }: Props) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, theirs, pending, submit } = useApiForm({
    schema: systems.create.body,
    defaultValues: system
      ? valuesOf(system)
      : { name: '', kind: 'web' as SystemKind, environment: 'production' as Environment },
    version: system?.version,
    send: (values, version) =>
      system
        ? call(systems.update, { params: { org, id: system.id }, body: { ...values, version } })
        : call(systems.create, { params: { org }, body: values }),
    onDone: (saved) => {
      void client.invalidateQueries(systemsQuery(org));
      // Its name is in the findings and assessments too.
      void refreshWork(client, org);
      announce(`${saved.name} is saved.`);
      onClose();
    },
    newest: async () => {
      const { systems: now } = await client.fetchQuery(systemsQuery(org));
      const saved = now.find(({ id }) => id === system?.id);
      return saved ? { values: valuesOf(saved), version: saved.version } : { version: 1 };
    },
  });
  return (
    <FormDialog
      title={system ? 'Edit the system' : 'New system'}
      action={system ? 'Save the system' : 'Add the system'}
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <Field label="Name" hint="Such as Billing API." error={errors.name?.message}>
        {(control) => <Input {...control} {...form.register('name')} autoComplete="off" />}
      </Field>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Kind" error={errors.kind?.message}>
          {(control) => (
            <Select {...control} {...form.register('kind')}>
              {SystemKind.options.map((kind) => (
                <option key={kind} value={kind}>
                  {systemKindName[kind]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Environment" error={errors.environment?.message}>
          {(control) => (
            <Select {...control} {...form.register('environment')}>
              {Environment.options.map((environment) => (
                <option key={environment} value={environment}>
                  {environmentName[environment]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <ChangedMeanwhile
        changes={[
          ['Name', theirs.name],
          ['Kind', theirs.kind && systemKindName[theirs.kind]],
          ['Environment', theirs.environment && environmentName[theirs.environment]],
        ]}
      />
    </FormDialog>
  );
}
