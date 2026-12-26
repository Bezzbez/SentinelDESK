import { WifiOff } from 'lucide-react';
import { useOffline } from 'next/offline';

/**
 * Next notices a lost connection by itself, also when only the server is out of reach. It keeps the
 * page, holds the next one back and opens it once the server answers again (next.config.ts).
 */
export function NoConnection() {
  const offline = useOffline();
  return (
    // Always in the page: an open dialog hides everything from screen readers that is not a live
    // region by then.
    <div aria-live="assertive">
      {offline && (
        <p className="mx-auto flex w-fit max-w-xl items-start gap-2.5 rounded-lg border border-field bg-navy px-4 py-3 font-medium shadow-xl shadow-bg tight:text-sm">
          <WifiOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 tight:hidden" />
          <span className="min-w-0">
            {navigator.onLine ? "We can't reach SentinelDesk." : 'You are offline.'} This page stays
            open, and the next one opens when the connection is back.
          </span>
        </p>
      )}
    </div>
  );
}
