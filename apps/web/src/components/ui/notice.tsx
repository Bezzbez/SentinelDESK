import { CircleAlert, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';

/** Always in the page, so that screen readers notice when the message appears. */
export function Problem({ children }: { children?: ReactNode }) {
  return (
    <div role="alert" className="empty:absolute">
      {children && (
        <p className="flex items-start gap-2.5 rounded-lg border border-field bg-navy px-3.5 py-3 font-medium">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <span className="min-w-0">{children}</span>
        </p>
      )}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="flex items-start gap-2.5 rounded-lg border border-line bg-navy px-3.5 py-3"
    >
      <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-blue" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
