'use client';

import { organizations } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { OtherEmailField } from '@/components/other-email-field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '../shell/organization';
import { invitationsQuery } from './queries';
import { RoleChoice } from './role-choice';

export function InviteDialog({ opener, onClose }: { opener: FocusTarget; onClose: () => void }) {
  const { slug: org, name } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: organizations.invite.body,
    defaultValues: { email: '', role: 'member' },
    send: (body) => call(organizations.invite, { params: { org }, body }),
    onDone: ({ email }) => {
      void client.invalidateQueries(invitationsQuery(org));
      announce(`Invitation sent to ${email}.`);
      onClose();
    },
  });

  return (
    <FormDialog
      title={`Invite someone to ${name}`}
      action="Send the invitation"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <OtherEmailField
        label="Email"
        hint="They get a link that works once, for 7 days."
        error={errors.email?.message}
        registration={form.register('email')}
      />
      <RoleChoice legend="Role" {...form.register('role')} />
    </FormDialog>
  );
}
