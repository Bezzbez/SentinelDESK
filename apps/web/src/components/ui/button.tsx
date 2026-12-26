import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const buttonStyle = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-[min(1.25rem,5vw)] font-semibold no-underline transition-[color,background-color,border-color,opacity,scale] duration-fast not-aria-disabled:active:scale-97 aria-disabled:cursor-progress aria-disabled:opacity-60',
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
  /** Takes no press for a moment, without looking any different: `useOneStep`. */
  resting?: boolean;
}

export function Button({
  look,
  busy,
  resting,
  className,
  type = 'button',
  onClick,
  ...rest
}: Props) {
  const off = busy || resting;
  return (
    <button
      type={type}
      aria-disabled={off || undefined}
      onClick={off ? (event) => event.preventDefault() : onClick}
      className={cn(
        buttonStyle({ look }),
        busy &&
          'relative overflow-hidden after:animate-busy after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-current',
        !busy && resting && 'aria-disabled:cursor-default aria-disabled:opacity-100',
        className,
      )}
      {...rest}
    />
  );
}
