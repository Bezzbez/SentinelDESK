import type { ReactNode } from 'react';
import type { ApiFailure } from '@/lib/api';
import { Button } from './ui/button';

const titles: Record<number, string> = {
  0: "We can't reach SentinelDesk",
  403: "Your role doesn't include this",
  404: "We couldn't find this",
  429: 'Too many requests',
};
const advice: Record<number, string> = {
  403: 'Ask an admin of your organization if you need it.',
  404: 'It may have moved, or you may not have access to it.',
};

interface Props {
  failure: ApiFailure;
  retry?: () => void;
  children?: ReactNode;
}

/** The whole-section answer when something could not be loaded. */
export function LoadProblem({ failure, retry, children }: Props) {
  const { status, message, requestId } = failure;
  const canRetry = retry && status !== 403 && status !== 404;
  return (
    <section role="alert" className="grid max-w-xl justify-items-start gap-3 py-6">
      <h2 className="text-xl">{titles[status] ?? "We couldn't load this"}</h2>
      <p className="text-soft">{advice[status] ?? message}</p>
      {status >= 500 && requestId && (
        <p className="text-sm wrap-anywhere text-soft">Reference for support: {requestId}</p>
      )}
      {canRetry && (
        <Button look="quiet" onClick={retry}>
          Try again
        </Button>
      )}
      {children}
    </section>
  );
}
