'use client';

import { Name, organizations, TimeZone, type Organization } from '@sentineldesk/contracts';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { meQuery } from '@/lib/session';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '../shell/organization';
import { TimeZoneSelect, zoneName } from './time-zone-select';

const organizationQuery = (org: string) =>
  queryOptions({
    queryKey: ['organization', org, 'settings'],
    queryFn: () => call(organizations.get, { params: { org } }),
  });

export function Settings() {
  const { slug, role } = useOrganization();
  const organization = useQuery(organizationQuery(slug));
  return (
    <div className="grid max-w-2xl gap-6">
      <div>
        <PageTitle>Settings</PageTitle>
        <p className="mt-1 text-soft">The organization&apos;s name and time zone</p>
      </div>
      {organization.data ? (
        role === 'admin' ? (
          <EditOrganization organization={organization.data} />
        ) : (
          <ReadOrganization organization={organization.data} />
        )
      ) : organization.isError ? (
        <LoadProblem failure={organization.error} retry={organization.refetch} />
      ) : (
        <Loading what="Loading settings" />
      )}
    </div>
  );
}

function ReadOrganization({ organization }: { organization: Organization }) {
  return (
    <section
      aria-label="Organization"
      className="grid gap-4 rounded-xl border border-line bg-panel p-6"
    >
      <dl className="grid gap-4">
        <div>
          <dt className="text-sm text-soft">Name</dt>
          <dd className="font-medium wrap-anywhere">{organization.name}</dd>
        </div>
        <div>
          <dt className="text-sm text-soft">Time zone</dt>
          <dd className="font-medium">{zoneName(organization.timeZone)}</dd>
        </div>
      </dl>
      <p className="border-t border-line pt-4 text-sm text-soft">
        Only admins can change these settings.
      </p>
    </section>
  );
}

const schema = z.strictObject({ name: Name, timeZone: TimeZone });

function EditOrganization({ organization }: { organization: Organization }) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  /** After a clash: loads what someone else saved and keeps only what was changed here. */
  const takeNewest = async () => {
    const newest = await client.fetchQuery(organizationQuery(org));
    form.reset(
      { name: newest.name, timeZone: newest.timeZone },
      { keepDirtyValues: true, keepErrors: true },
    );
  };
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: { name: organization.name, timeZone: organization.timeZone },
    send: (changes) =>
      call(organizations.update, {
        params: { org },
        body: { ...changes, version: organization.version },
      }),
    onDone: (saved) => {
      client.setQueryData(organizationQuery(org).queryKey, saved);
      form.reset({ name: saved.name, timeZone: saved.timeZone });
      void client.invalidateQueries(meQuery);
      announce('Settings saved.');
    },
    onFailure: ({ status }) => {
      if (status === 409) void takeNewest();
    },
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={submit}
      className="grid gap-5 rounded-xl border border-line bg-panel p-6"
    >
      <Field label="Name" error={errors.name?.message}>
        {(control) => <Input {...control} {...form.register('name')} autoComplete="organization" />}
      </Field>
      <Field
        label="Time zone"
        error={errors.timeZone?.message}
        hint="Decides when a day starts and ends for this organization."
      >
        {(control) => (
          <TimeZoneSelect
            {...control}
            {...form.register('timeZone')}
            current={organization.timeZone}
          />
        )}
      </Field>
      <Problem>{problem}</Problem>
      <Button type="submit" busy={pending} className="justify-self-start">
        Save the settings
      </Button>
    </form>
  );
}
