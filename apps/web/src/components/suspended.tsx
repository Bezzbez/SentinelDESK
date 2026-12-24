import { CirclePause } from 'lucide-react';

/** An icon and a word: colors mean severity here, not status. */
export function Suspended() {
  return (
    <span className="font-medium sm:whitespace-nowrap">
      <CirclePause aria-hidden="true" className="-mt-0.5 mr-1.5 inline size-4" />
      Suspended
    </span>
  );
}
