import { roles, type Role } from '@sentineldesk/contracts';
import type { ComponentProps } from 'react';
import { roleAbout, roleName } from '@/lib/format';

interface Props extends ComponentProps<'input'> {
  legend: string;
  /** The role that gets focus first, when this is the first thing in a dialog. */
  startAt?: Role;
}

/** Radio buttons, so that what each role means is visible before choosing. */
export function RoleChoice({ legend, startAt, ...input }: Props) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 font-medium">{legend}</legend>
      {roles.map((role) => (
        <label
          key={role}
          className="flex min-h-11 items-start gap-3 rounded-lg border border-field px-3.5 py-2.5 has-checked:border-blue has-checked:bg-navy"
        >
          <input
            {...input}
            type="radio"
            value={role}
            autoFocus={role === startAt}
            className="mt-0.5 size-5 shrink-0 accent-blue"
          />
          <span>
            <span className="block font-medium">{roleName[role]}</span>
            <span className="block text-sm text-soft">{roleAbout[role]}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
