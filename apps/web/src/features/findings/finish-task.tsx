import type { ComponentProps } from 'react';

interface Props extends ComponentProps<'input'> {
  task: { title: string };
}

/** R3: closing a finding offers to finish its task in the same step. */
export function FinishTask({ task, ...control }: Props) {
  return (
    <label className="flex min-h-11 items-start gap-3 rounded-lg py-1.5">
      <input type="checkbox" {...control} className="mt-0.5 size-5 shrink-0 accent-blue" />
      <span className="wrap-anywhere">Also mark the task “{task.title}” as done</span>
    </label>
  );
}
