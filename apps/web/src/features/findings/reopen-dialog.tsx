'use client';

import { findings, type FindingDetails } from '@sentineldesk/contracts';
import { useAnnounce } from '@/components/announcer';
import { FormDialog } from '@/components/form-dialog';
import { Field, Textarea } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useApiForm } from '@/lib/use-api-form';
import { sd } from '@/lib/words';
import { useFindingForm } from '@/queries/findings';

interface Props {
  finding: FindingDetails;
  opener: FocusTarget;
  onClose: () => void;
}

const schema = findings.reopen.body.omit({ version: true });

export function ReopenDialog({ finding, opener, onClose }: Props) {
  const announce = useAnnounce();
  const { params, put, ...shared } = useFindingForm(finding);
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: { reason: '' },
    send: (values, version) => call(findings.reopen, { params, body: { ...values, version } }),
    onDone: (saved) => {
      put(saved);
      announce(`${sd(saved.number)} is open again.`);
      onClose();
    },
    ...shared,
  });
  return (
    <FormDialog
      title={`Reopen ${sd(finding.number)}?`}
      action="Reopen the finding"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft">
        It starts again at “Open”
        {finding.planned && ', and the task that fixed it goes back to work'}. Earlier retests stay
        in its record.
      </p>
      <Field
        label="Reason"
        hint="What shows that the problem is back?"
        error={errors.reason?.message}
      >
        {(control) => <Textarea {...control} {...form.register('reason')} />}
      </Field>
    </FormDialog>
  );
}
