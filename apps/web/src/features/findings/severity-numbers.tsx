'use client';

import { Severity } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { SeverityName } from '@/components/severity';
import { useOrganization } from '@/lib/organization';
import { numbersQuery } from '@/queries/findings';

interface Props {
  chosen: Severity | 'any';
  onChoose: (severity: Severity | 'any') => void;
}

/** How many of each severity are open. Each one is also the filter for its list. */
export function SeverityNumbers({ chosen, onChoose }: Props) {
  const { slug: org } = useOrganization();
  const { data } = useQuery(numbersQuery(org));
  return (
    <div role="group" aria-label="Severity" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Severity.options.map((severity) => (
        <button
          key={severity}
          type="button"
          aria-pressed={chosen === severity}
          onClick={() => onChoose(chosen === severity ? 'any' : severity)}
          className="grid gap-0.5 rounded-xl border border-line bg-panel px-4 py-3 text-left transition-colors duration-150 hover:border-field aria-pressed:border-blue aria-pressed:bg-navy"
        >
          <SeverityName severity={severity} />{' '}
          <span className="font-head text-xl font-semibold tabular-nums">
            {data ? data[severity].open : <span aria-hidden="true">&nbsp;</span>}{' '}
            <span className="font-sans text-sm font-normal text-soft">
              {data && `open of ${data[severity].total}`}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
