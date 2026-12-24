'use client';

import { platform, type PlatformOrganization } from '@sentineldesk/contracts';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { OtherEmailField } from '@/components/other-email-field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';

interface Props {
  organization: PlatformOrganization;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
}

export function InviteAdminDialog({
  organization: { id, name },
  opener,
  onClose,
  onFailure,
}: Props) {
  const announce = useAnnounce();
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: platform.inviteFirstAdmin.body,
    defaultValues: { email: '' },
    send: (body) => call(platform.inviteFirstAdmin, { params: { id }, body }),
    onDone: (_result, { email }) => {
      announce(`${email} is invited to run ${name}. The link works for 7 days.`);
      onClose();
    },
    onFailure,
  });
  return (
    <FormDialog
      title="Send the invitation again"
      action="Send the invitation"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft wrap-anywhere">
        For the first admin of {name}. The link you sent earlier stops working.
      </p>
      <OtherEmailField
        label="First admin's email"
        hint="The new link works once, for 7 days."
        error={errors.email?.message}
        registration={form.register('email')}
      />
    </FormDialog>
  );
}
