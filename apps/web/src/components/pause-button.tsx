import { Pause, Play } from 'lucide-react';
import { cn } from '@/lib/cn';

interface Props {
  paused: boolean;
  onChange: (paused: boolean) => void;
  /** Named for what it stops, when a page has two of them. */
  what?: string;
  className?: string;
}

/** For people who are distracted by moving pictures. With motion turned off there are none. */
export function PauseButton({ paused, onChange, what = 'the animation', className }: Props) {
  const Icon = paused ? Play : Pause;
  return (
    <button
      type="button"
      onClick={() => onChange(!paused)}
      className={cn(
        'flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-soft transition-colors duration-fast hover:text-ink motion-reduce:hidden',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      <span className="max-sm:sr-only">
        {paused ? 'Play' : 'Pause'} {what}
      </span>
    </button>
  );
}
