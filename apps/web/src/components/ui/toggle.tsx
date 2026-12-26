import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  on: boolean;
  onChange: (on: boolean, from: HTMLElement) => void;
  children: ReactNode;
  about?: string;
  /** Waits for an answer. It keeps the focus and shows what was chosen. */
  busy?: boolean;
  disabled?: boolean;
  className?: string;
}

/** For a setting that applies at once. A choice that is sent with a form is a checkbox. */
export function Toggle({ on, onChange, children, about, busy, disabled, className }: Props) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-disabled={busy || undefined}
      aria-describedby={about && id}
      disabled={disabled}
      onClick={({ currentTarget }) => !busy && onChange(!on, currentTarget)}
      className={cn(
        'group flex min-h-11 items-center gap-3 rounded-lg text-left aria-disabled:cursor-progress disabled:cursor-default disabled:opacity-60',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full border border-field bg-bg transition-colors duration-normal group-aria-checked:border-blue group-aria-checked:bg-blue"
      >
        <span
          className={cn(
            'absolute top-[3px] left-[3px] size-4 rounded-full bg-soft transition-[translate,background-color] duration-normal ease-settle group-aria-checked:translate-x-5 group-aria-checked:bg-bg',
            busy && 'animate-breathe',
          )}
        />
      </span>
      <span className="leading-snug">
        {children}
        {about && (
          <span id={id} className="block text-sm text-soft">
            {about}
          </span>
        )}
      </span>
    </button>
  );
}
