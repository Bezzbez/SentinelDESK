import { useId, type ComponentProps, type ReactNode } from 'react';
import { FieldError } from './ui/field';

interface Props extends Omit<ComponentProps<'input'>, 'title' | 'about'> {
  name: string;
  title: string;
  about?: ReactNode;
}

/** One of a few answers, with room to say what it means. */
export function Choice({ title, about, ...rest }: Props) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-field bg-bg px-3.5 py-2.5 transition-colors duration-fast hover:border-blue has-checked:border-blue has-checked:bg-navy">
      <input type="radio" className="mt-0.5 size-5 shrink-0 accent-blue" {...rest} />
      <span className="min-w-0">
        <span className="font-medium">{title}</span>
        {about && <span className="block text-sm text-soft">{about}</span>}
      </span>
    </label>
  );
}

interface ChoicesProps {
  legend: string;
  error?: string;
  children: ReactNode;
}

export function Choices({ legend, error, children }: ChoicesProps) {
  const errorId = useId();
  return (
    <fieldset aria-describedby={errorId} className="grid min-w-0 gap-2">
      <legend className="mb-1.5 font-medium">{legend}</legend>
      {children}
      <FieldError id={errorId}>{error}</FieldError>
    </fieldset>
  );
}
