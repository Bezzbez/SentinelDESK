'use client';

import { me } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useAnnounce } from '@/components/announcer';
import { ActionButton } from '@/components/ui/action-button';
import { Field, Input } from '@/components/ui/field';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { meQuery } from '@/lib/session';
import { useApiForm } from '@/lib/use-api-form';
import { Section } from '@/components/section';

export function NameSection({ name }: { name: string }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const { form, errors, problem, pending, failed, submit } = useApiForm({
    schema: me.update.body,
    defaultValues: { name },
    send: (body) => call(me.update, { body }),
    onDone: (saved) => {
      client.setQueryData(meQuery.queryKey, saved);
      void client.invalidateQueries({ queryKey: ['organization'] });
      form.reset({ name: saved.user.name });
      announce('Name saved.');
    },
  });
  return (
    <Section title="Your name" about="Shown to the people in your organizations.">
      <form method="post" noValidate onSubmit={submit} className="grid max-w-md grid-cols-1 gap-4">
        <Field label="Name" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register('name')} autoComplete="name" />}
        </Field>
        <Problem>{problem}</Problem>
        <ActionButton type="submit" busy={pending} failed={failed} className="justify-self-start">
          Save the name
        </ActionButton>
      </form>
    </Section>
  );
}
