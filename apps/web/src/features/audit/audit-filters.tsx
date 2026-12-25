'use client';

import { useId } from 'react';
import { FieldError, Filter, Input, Select } from '@/components/ui/field';
import { useTyped } from '@/lib/use-typed';
import { PersonSelect } from '@/components/person-select';
import { ProjectSelect } from '@/components/project-select';
import { useOrganization } from '@/lib/organization';
import type { Filters } from './filters';
import { kindsFor, recordKindName } from './record-kinds';

interface Props {
  filters: Filters;
  /** What is wrong with the two dates. */
  problem: string | undefined;
  onChange: (changed: Partial<Filters>) => void;
}

export function AuditFilters({ filters, problem, onChange }: Props) {
  const { role } = useOrganization();
  const errorId = useId();
  const kinds = new Set<Filters['kind']>(['any', ...kindsFor(role), filters.kind]);
  const wrong = { 'aria-describedby': errorId, 'aria-invalid': Boolean(problem) };
  return (
    <div role="search" aria-label="Audit trail" className="grid gap-2">
      <div className="flex flex-wrap items-end gap-3">
        {/* Members see only what they did themselves. */}
        {role !== 'member' && (
          <PersonSelect
            name="Person"
            names={{ me: 'Only me', everyone: 'Everyone', someone: 'One person' }}
            value={filters.actor}
            onChange={(event) => onChange({ actor: event.target.value })}
          />
        )}
        <Filter name="Kind of record">
          <Select
            aria-label="Kind of record"
            value={filters.kind}
            onChange={(event) => onChange({ kind: event.target.value as Filters['kind'] })}
          >
            {[...kinds].map((kind) => (
              <option key={kind} value={kind}>
                {kind === 'any' ? 'Every kind' : recordKindName(kind)}
              </option>
            ))}
          </Select>
        </Filter>
        <ProjectSelect
          value={filters.project}
          onChange={(event) => onChange({ project: event.target.value })}
        />
        <div className="flex min-w-0 flex-wrap gap-3 max-sm:basis-full">
          <DayFilter
            label="From"
            day={filters.from}
            max={filters.to}
            onChange={(from) => onChange({ from })}
          />
          <DayFilter
            label="To"
            day={filters.to}
            min={filters.from}
            onChange={(to) => onChange({ to })}
            {...wrong}
          />
        </div>
      </div>
      <FieldError id={errorId}>{problem}</FieldError>
    </div>
  );
}

interface DayProps {
  label: string;
  day: string;
  min?: string;
  max?: string;
  onChange: (day: string) => void;
}

/** While a year is typed, every digit makes a date. Only the finished one should be asked for. */
function DayFilter({ label, day, onChange, ...rest }: DayProps) {
  const [text, setText] = useTyped(day, onChange);
  return (
    <label className="grid min-w-0 gap-1 max-sm:flex-[1_1_9.5rem]">
      <span className="text-sm text-soft">{label}</span>
      <Input
        {...rest}
        type="date"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="sm:w-auto"
      />
    </label>
  );
}
