'use client';

import { useQuery } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { Select } from '@/components/ui/field';
import { useOrganization } from '../shell/organization';
import { membersQuery } from './queries';

interface Props extends ComponentProps<'select'> {
  /** "me", "everyone" or a member's id. */
  value: string;
  /** `someone` stands for a person who is not in the list, or not yet. */
  names: { me: string; everyone: string; someone: string };
}

/** Filters a list by one person. */
export function PersonSelect({ value, names, ...rest }: Props) {
  const { slug: org, membershipId } = useOrganization();
  const members = useQuery(membersQuery(org)).data?.members ?? [];
  const others = members.filter(({ id }) => id !== membershipId);
  const known = ['me', 'everyone'].includes(value) || others.some(({ id }) => id === value);
  return (
    <Select
      value={value}
      className="w-auto max-w-44 max-sm:max-w-none max-sm:flex-[1_1_9rem]"
      {...rest}
    >
      <option value="me">{names.me}</option>
      <option value="everyone">{names.everyone}</option>
      {!known && <option value={value}>{names.someone}</option>}
      {others.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}
