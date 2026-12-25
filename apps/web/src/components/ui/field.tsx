import { CircleAlert } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const controlStyle =
  'min-h-11 w-full min-w-0 rounded-lg border border-field bg-bg px-3.5 text-ink placeholder:text-soft aria-invalid:border-2 aria-invalid:border-ink';

export interface ControlProps {
  id: string;
  'aria-describedby': string;
  'aria-invalid': boolean;
}

interface Props {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (control: ControlProps) => ReactNode;
}

/** A label, a control, an optional hint and an error that is tied to the control and read out. */
export function Field({ label, hint, error, children }: Props) {
  const id = useId();
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': `${id}-error ${id}-hint`,
        'aria-invalid': Boolean(error),
      })}
      <FieldError id={`${id}-error`}>{error}</FieldError>
      <p id={`${id}-hint`} className="text-sm text-soft empty:hidden">
        {hint}
      </p>
    </div>
  );
}

/** Always in the page, so that screen readers notice when a message appears. */
export function FieldError({ id, children }: { id: string; children?: string }) {
  return (
    <p id={id} aria-live="polite" className="text-sm font-medium empty:absolute">
      {children && (
        <span className="flex items-start gap-1.5">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {children}
        </span>
      )}
    </p>
  );
}

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cn(controlStyle, className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(controlStyle, 'field-sizing-content max-h-80 min-h-24 py-2.5', className)}
      {...rest}
    />
  );
}

export function Select({ className, ...rest }: ComponentProps<'select'>) {
  return <select className={cn(controlStyle, 'pr-2', className)} {...rest} />;
}

/** A filter above a list, with its name in view. Put the same name on the control inside. */
export const Filter = ({ name, children }: { name: string; children: ReactNode }) => (
  <label className="grid min-w-0 gap-1 max-sm:flex-[1_1_8rem] sm:max-w-44">
    <span className="text-sm text-soft">{name}</span>
    {children}
  </label>
);
