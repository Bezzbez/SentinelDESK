'use client';

import type { ComponentProps } from 'react';
import { Filter, Select } from '@/components/ui/field';
import { useOrganization } from '@/lib/organization';
import { useEveryone } from '@/features/people/use-people';

interface Props extends Omit<ComponentProps<'select'>, 'name'> {
  name: string;
  /** "me", "everyone" or a member's id. */
  value: string;
  /** `someone` stands for a person who is not in the list, or not yet. */
  names: { me: string; everyone: string; someone: string };
}

/** Filters a list by one person. */
export function PersonSelect({ name, value, names, ...rest }: Props) {
  const { membershipId } = useOrganization();
  const members = useEveryone().data ?? [];
  const others = members.filter(({ id }) => id !== membershipId);
  const known = ['me', 'everyone'].includes(value) || others.some(({ id }) => id === value);
  return (
    <Filter name={name}>
      <Select aria-label={name} value={value} {...rest}>
        <option value="me">{names.me}</option>
        <option value="everyone">{names.everyone}</option>
        {!known && <option value={value}>{names.someone}</option>}
        {others.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
      </Select>
    </Filter>
  );
}
