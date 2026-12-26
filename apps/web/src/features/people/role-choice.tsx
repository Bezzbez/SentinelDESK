import { roles, type Role } from '@sentineldesk/contracts';
import type { ComponentProps } from 'react';
import { Choice, Choices } from '@/components/choice';
import { roleAbout, roleName } from '@/lib/format';

interface Props extends Omit<ComponentProps<'input'>, 'title' | 'about'> {
  name: string;
  legend: string;
  /** The role that gets focus first, when this is the first thing in a dialog. */
  startAt?: Role;
}

/** Radio buttons, so that what each role means is visible before choosing. */
export function RoleChoice({ legend, startAt, ...input }: Props) {
  return (
    <Choices legend={legend}>
      {roles.map((role) => (
        <Choice
          key={role}
          {...input}
          value={role}
          autoFocus={role === startAt}
          // Already in the first picture: the form sets it later, which looks like a change.
          defaultChecked={role === startAt}
          title={roleName[role]}
          about={roleAbout[role]}
        />
      ))}
    </Choices>
  );
}
