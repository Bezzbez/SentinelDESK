import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * A table that becomes labelled rows on phones.
 * The roles are written out because changing `display` makes some browsers forget them.
 */
export function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel">
      <table role="table" aria-label={label} className="w-full border-collapse max-sm:block">
        <thead role="rowgroup" className="max-sm:sr-only">
          <tr role="row">
            {columns.map((column) => (
              <th
                key={column}
                role="columnheader"
                scope="col"
                className="border-b border-line px-4 py-3 text-left text-sm font-medium text-soft"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-sm:block">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return (
    <tr
      role="row"
      className="not-first:border-t not-first:border-line transition-colors duration-150 hover:bg-navy max-sm:grid max-sm:gap-1 max-sm:px-4 max-sm:py-3"
    >
      {children}
    </tr>
  );
}

/** `label` repeats the column name in front of the value on phones. */
export function Cell({ label, className, ...rest }: ComponentProps<'td'> & { label?: string }) {
  return (
    <td
      role="cell"
      data-label={label}
      className={cn(
        'px-4 py-3 align-middle max-sm:px-0 max-sm:py-0.5 max-sm:empty:hidden',
        label &&
          'max-sm:grid max-sm:grid-cols-[6.5rem_minmax(0,1fr)] max-sm:items-baseline max-sm:before:text-sm max-sm:before:text-soft max-sm:before:content-[attr(data-label)]',
        className,
      )}
      {...rest}
    />
  );
}
