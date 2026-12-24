import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const buttonStyle = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-5 font-semibold no-underline transition-colors duration-150 aria-disabled:cursor-progress aria-disabled:opacity-60',
  {
    variants: {
      look: {
        main: 'border-blue bg-blue text-bg hover:border-ink hover:bg-ink',
        quiet: 'border-field bg-panel text-ink hover:border-blue',
        /** For steps that take something away. Light instead of red: red means Critical here. */
        firm: 'border-ink bg-ink text-bg hover:border-soft hover:bg-soft',
        plain: 'border-transparent px-3 text-soft hover:text-ink',
      },
    },
    defaultVariants: { look: 'main' },
  },
);

interface Props extends ComponentProps<'button'>, VariantProps<typeof buttonStyle> {
  /** Shows that work is going on. The button keeps focus, unlike with `disabled`. */
  busy?: boolean;
}

export function Button({ look, busy, className, type = 'button', onClick, ...rest }: Props) {
  return (
    <button
      type={type}
      aria-disabled={busy || undefined}
      onClick={busy ? (event) => event.preventDefault() : onClick}
      className={cn(buttonStyle({ look }), className)}
      {...rest}
    />
  );
}
