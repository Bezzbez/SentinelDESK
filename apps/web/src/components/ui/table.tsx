import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * A table that becomes labelled rows on phones and narrow windows (globals.css, "wide").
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
      <table role="table" aria-label={label} className="w-full border-collapse max-wide:block">
        <thead role="rowgroup" className="max-wide:sr-only">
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
        <tbody role="rowgroup" className="max-wide:block">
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
      className="not-first:border-t not-first:border-line transition-colors duration-150 hover:bg-navy max-wide:grid max-wide:gap-1 max-wide:px-4 max-wide:py-3"
    >
      {children}
    </tr>
  );
}

/** `label` repeats the column name in front of the value there. */
export function Cell({ label, className, ...rest }: ComponentProps<'td'> & { label?: string }) {
  return (
    <td
      role="cell"
      data-label={label}
      className={cn(
        'px-4 py-3 align-middle max-wide:px-0 max-wide:py-0.5 max-wide:empty:hidden',
        label &&
          'max-wide:grid max-wide:grid-cols-[6.5rem_minmax(0,1fr)] max-wide:items-baseline max-wide:before:text-sm max-wide:before:text-soft max-wide:before:content-[attr(data-label)]',
        className,
      )}
      {...rest}
    />
  );
}
