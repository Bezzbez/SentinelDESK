'use client';

import { platform } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { OtherEmailField } from '@/components/other-email-field';
import { Field, Input } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { putOrganization } from './queries';
import { suggestSlug } from './suggest-slug';

interface Props {
  opener: FocusTarget;
  onClose: () => void;
}

export function NewOrganizationDialog({ opener, onClose }: Props) {
  const client = useQueryClient();
  const announce = useAnnounce();
  // The address follows the name until someone types their own. Emptying it starts that again.
  const ownAddress = useRef(false);
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: platform.createOrganization.body,
    defaultValues: { name: '', slug: '', adminEmail: '' },
    send: (body) => call(platform.createOrganization, { body }),
    onDone: (created, { adminEmail }) => {
      putOrganization(client, created);
      announce(
        `${created.name} is ready. ${adminEmail} is invited, and the link works for 7 days.`,
      );
      onClose();
    },
  });

  return (
    <FormDialog
      title="New organization"
      action="Create and invite"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <Field label="Name" error={errors.name?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('name', {
              onChange: (event: { target: { value: string } }) => {
                if (ownAddress.current) return;
                form.setValue('slug', suggestSlug(event.target.value));
                form.clearErrors('slug');
              },
            })}
            autoComplete="off"
          />
        )}
      </Field>
      <Field
        label="Address"
        error={errors.slug?.message}
        hint="Part of its links, as in /o/halden-systems. It can't be changed later."
      >
        {(control) => (
          <Input
            {...control}
            {...form.register('slug', {
              onChange: (event: { target: { value: string } }) => {
                ownAddress.current = event.target.value !== '';
              },
            })}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
      </Field>
      <OtherEmailField
        label="First admin's email"
        hint="They get a link that works once, for 7 days, and then run the organization."
        error={errors.adminEmail?.message}
        registration={form.register('adminEmail')}
      />
    </FormDialog>
  );
}
