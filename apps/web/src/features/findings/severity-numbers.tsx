'use client';

import { Severity } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { ChangingNumber } from '@/components/changing-number';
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
    // As many beside each other as fit with their whole names: four, two or one.
    <div role="group" aria-label="Severity" className="@container">
      <div className="grid gap-2 @min-[9.75rem]:grid-cols-2 @min-[22rem]:grid-cols-4 sm:gap-3">
        {Severity.options.map((severity) => (
          <button
            key={severity}
            type="button"
            aria-pressed={chosen === severity}
            onClick={() => onChoose(chosen === severity ? 'any' : severity)}
            className="grid gap-0.5 rounded-xl border border-line bg-panel px-2.5 py-2 text-left sm:px-4 sm:py-3 transition-colors duration-fast hover:border-field aria-pressed:border-blue aria-pressed:bg-navy"
          >
            <SeverityName
              severity={severity}
              className="max-sm:text-sm @max-[11rem]:[&_svg]:hidden"
            />{' '}
            <span className="font-head text-xl font-semibold tabular-nums">
              {data ? (
                <ChangingNumber n={data[severity].open} />
              ) : (
                <span aria-hidden="true">&nbsp;</span>
              )}{' '}
              <span className="font-sans text-sm font-normal text-soft max-sm:sr-only">
                {data && `open of ${data[severity].total}`}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
