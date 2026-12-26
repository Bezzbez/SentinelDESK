'use client';

import { useId, useState } from 'react';
import { matchesWords } from '@/lib/match-words';
import { Input } from './ui/field';

export interface Choice {
  id: string;
  name: string;
  /** Why this one stays chosen. */
  fixed?: string;
}

interface Props {
  legend: string;
  hint?: string;
  /** Shown when there is nothing to choose from. */
  none: string;
  choices: Choice[];
  chosen: string[];
  onChange: (ids: string[]) => void;
}

/** Up to this many are easy to read without a search. */
const handful = 6;

/** Checkboxes for choosing several people or teams. */
export function PickList({ legend, hint, none, choices, chosen, onChange }: Props) {
  const hintId = useId();
  const [search, setSearch] = useState('');
  const shown = choices.filter(({ name }) => matchesWords(name, search));

  return (
    <fieldset aria-describedby={hintId} className="grid min-w-0 gap-2">
      <legend className="mb-1.5 font-medium">
        {legend} <span className="font-normal text-soft">({chosen.length} chosen)</span>
      </legend>
      {choices.length > handful && (
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          // Enter would send the form around this list.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          placeholder="Search by name"
          aria-label={`Search ${legend.toLowerCase()} by name`}
        />
      )}
      <div className="max-h-60 overflow-y-auto rounded-lg border border-field bg-bg p-1.5">
        {shown.map(({ id, name, fixed }) => (
          <label
            key={id}
            className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors duration-fast hover:bg-navy"
          >
            <input
              type="checkbox"
              checked={chosen.includes(id)}
              disabled={Boolean(fixed)}
              onChange={(event) =>
                onChange(
                  event.target.checked ? [...chosen, id] : chosen.filter((other) => other !== id),
                )
              }
              className="size-5 shrink-0 accent-blue"
            />
            <span className="min-w-0 wrap-anywhere">
              {name}
              {fixed && <span className="block text-sm text-soft">{fixed}</span>}
            </span>
          </label>
        ))}
        {!shown.length && (
          <p className="px-2 py-2.5 text-soft">
            {choices.length ? 'No match. Try another name.' : none}
          </p>
        )}
      </div>
      <p id={hintId} className="text-sm text-soft empty:hidden">
        {hint}
      </p>
    </fieldset>
  );
}
