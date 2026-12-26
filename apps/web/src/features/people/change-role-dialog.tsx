'use client';

import { organizations, Role, type Member } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { withArticle } from '@/lib/format';
import { useApiForm } from '@/lib/use-api-form';
import { useOrganization } from '@/lib/organization';
import { putMember } from '@/queries/people';
import { RoleChoice } from './role-choice';

const schema = z.strictObject({ role: Role });

interface Props {
  member: Member;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
}

export function ChangeRoleDialog({ member, opener, onClose, onFailure }: Props) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: { role: member.role },
    send: ({ role }) =>
      call(organizations.changeRole, {
        params: { org, id: member.id },
        body: { role, version: member.version ?? 1 },
      }),
    onDone: (changed) => {
      putMember(client, org, changed);
      announce(`${changed.name} is now ${withArticle[changed.role]}.`);
      onClose();
    },
    onFailure,
  });

  return (
    <FormDialog
      title={`Change ${member.name}'s role`}
      action="Change the role"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <RoleChoice legend="Role" startAt={member.role} {...form.register('role')} />
      <p className="text-sm text-soft">
        The new role applies at once. They are signed out and have to sign in again.
      </p>
    </FormDialog>
  );
}
