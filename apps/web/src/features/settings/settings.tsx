'use client';

import { Fact } from '@/components/fact';
import { Name, organizations, TimeZone, type Organization } from '@sentineldesk/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { ActionButton } from '@/components/ui/action-button';
import { Field, Input } from '@/components/ui/field';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { meQuery } from '@/lib/session';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '@/lib/organization';
import { organizationQuery } from '@/queries/organization';
import { LeaveSection } from './leave-section';
import { TimeZoneSelect, zoneName } from '@/components/time-zone-select';

export function Settings() {
  const { slug, role } = useOrganization();
  const organization = useQuery(organizationQuery(slug));
  return (
    <div className="grid max-w-2xl grid-cols-1 gap-6">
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
      <LeaveSection />
    </div>
  );
}

function ReadOrganization({ organization }: { organization: Organization }) {
  return (
    <section
      aria-label="Organization"
      className="grid grid-cols-1 gap-4 rounded-xl border border-line bg-panel p-[min(1.5rem,6vw)]"
    >
      <dl className="grid gap-4">
        <Fact name="Name">{organization.name}</Fact>
        <Fact name="Time zone">{zoneName(organization.timeZone)}</Fact>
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
  const { form, errors, problem, theirs, pending, failed, submit } = useApiForm({
    schema,
    defaultValues: { name: organization.name, timeZone: organization.timeZone },
    version: organization.version,
    send: (changes, version) =>
      call(organizations.update, {
        params: { org },
        body: { ...changes, version },
      }),
    onDone: (saved) => {
      client.setQueryData(organizationQuery(org).queryKey, saved);
      form.reset({ name: saved.name, timeZone: saved.timeZone });
      void client.invalidateQueries(meQuery);
      announce('Settings saved.');
    },
    newest: async () => {
      const { name, timeZone, version } = await client.fetchQuery(organizationQuery(org));
      return { values: { name, timeZone }, version };
    },
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={submit}
      className="grid grid-cols-1 gap-5 rounded-xl border border-line bg-panel p-[min(1.5rem,6vw)]"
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
      <ChangedMeanwhile
        changes={[
          ['Name', theirs.name],
          ['Time zone', theirs.timeZone && zoneName(theirs.timeZone)],
        ]}
      />
      <ActionButton type="submit" busy={pending} failed={failed} className="justify-self-start">
        Save the settings
      </ActionButton>
    </form>
  );
}
