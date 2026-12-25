import type { ReactNode } from 'react';

interface Props {
  name: string;
  children: ReactNode;
  className?: string;
}

/** A label and its value, inside a `dl`. */
export function Fact({ name, children, className = '' }: Props) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-sm text-soft">{name}</dt>
      <dd className="font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}
