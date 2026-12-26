'use client';

import { findings, needsEvidence, type FindingDetails } from '@sentineldesk/contracts';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { Choice, Choices } from '@/components/choice';
import { FormDialog } from '@/components/form-dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useMe } from '@/lib/session';
import { useApiForm } from '@/lib/use-api-form';
import { sd, severityName } from '@/lib/words';
import { FinishTask } from './finish-task';
import { useFindingForm } from '@/queries/findings';

interface Props {
  finding: FindingDetails;
  opener: FocusTarget;
  onClose: () => void;
}

const schema = findings.retest.body
  .omit({ version: true })
  .extend({ result: z.enum(['passed', 'failed'], 'Choose what the retest showed.') });

/** R4 to R7. The tester is whoever is signed in, so there is no field for it. */
export function RetestDialog({ finding, opener, onClose }: Props) {
  const announce = useAnnounce();
  const name = useMe().data?.user.name;
  const { params, put, ...shared } = useFindingForm(finding);
  const strict = needsEvidence(finding.severity);
  const { form, errors, problem, pending, submit } = useApiForm({
    schema,
    defaultValues: {
      // Nobody should record a result that they did not choose.
      result: undefined,
      notes: '',
      evidenceUrl: null,
      finishTask: finding.may.finishTask,
    },
    send: ({ finishTask, ...values }, version) =>
      call(findings.retest, {
        params,
        body: { ...values, version, finishTask: Boolean(finishTask) && values.result === 'passed' },
      }),
    onDone: (saved) => {
      put(saved);
      announce(
        saved.status === 'closed'
          ? `${sd(saved.number)} passed its retest and is closed.`
          : saved.awaitsConfirmation
            ? `${sd(saved.number)} passed its retest. A second person is asked to confirm it.`
            : `${sd(saved.number)} goes back to work.`,
      );
      onClose();
    },
    ...shared,
  });
  const result = form.watch('result');
  const passed = result === 'passed';

  return (
    <FormDialog
      title={`Retest ${sd(finding.number)}`}
      action="Record the retest"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <p className="text-soft wrap-anywhere">
        Recorded under your name{name && `, ${name}`}. It cannot be changed afterwards.
      </p>
      <Choices legend="Result" error={errors.result?.message}>
        <Choice
          title="Passed"
          about={
            finding.needsSecondPerson
              ? `The problem is gone. An admin or manager then confirms it, and the finding closes.${finding.severity === 'critical' ? '' : ' It was critical, so it still needs this second person.'}`
              : 'The problem is gone. This closes the finding.'
          }
          value="passed"
          {...form.register('result')}
        />
        <Choice
          title="Failed"
          about="The problem is still there. The finding goes back to “In progress”."
          value="failed"
          {...form.register('result')}
        />
      </Choices>
      <Field
        label="What did you test?"
        hint="What you tried and what happened, so that someone else can repeat it."
        error={errors.notes?.message}
      >
        {(control) => <Textarea {...control} {...form.register('notes')} />}
      </Field>
      <Field
        label="Link to the evidence"
        hint={
          result !== 'failed' && strict
            ? `Needed to close a finding with severity ${severityName[finding.severity]}. It has to start with https://.`
            : 'Optional. It has to start with https://.'
        }
        error={errors.evidenceUrl?.message}
      >
        {(control) => (
          <Input
            {...control}
            {...form.register('evidenceUrl', {
              setValueAs: (url: string | null) => url?.trim() || null,
            })}
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
          />
        )}
      </Field>
      {passed && finding.may.finishTask && finding.task && (
        <FinishTask task={finding.task} {...form.register('finishTask')} />
      )}
    </FormDialog>
  );
}
