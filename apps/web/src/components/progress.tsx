import { count } from '@/lib/words';

/** How much is done, as words and as a bar. */
export function Progress({ done, total }: { done: number; total: number }) {
  if (!total) return <p className="text-soft">No tasks yet</p>;
  return (
    <div className="grid gap-2">
      <p className="font-medium">
        {done} of {count(total, 'task')} done
      </p>
      <progress
        aria-hidden="true"
        value={done}
        max={total}
        className="h-2 w-full appearance-none overflow-hidden rounded-full border-0 bg-line [&::-moz-progress-bar]:bg-blue [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-blue"
      />
    </div>
  );
}
