'use client';

import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/cn';
import { changeTheme, useTheme } from '@/lib/theme';
import { useAnnounce } from './announcer';

/** Changes between dark and light. The setting with its words is on the account page. */
export function ThemeButton({ className }: { className?: string }) {
  const light = useTheme() === 'light';
  const announce = useAnnounce();
  const mark = 'col-start-1 row-start-1 size-5 transition-[rotate,scale] duration-slow ease-glide';
  return (
    <button
      type="button"
      aria-label={light ? 'Use dark colors' : 'Use light colors'}
      onClick={({ currentTarget }) => {
        changeTheme(light ? 'dark' : 'light', currentTarget);
        announce(light ? 'Dark colors.' : 'Light colors.');
      }}
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-lg text-soft transition-colors duration-fast hover:text-ink',
        className,
      )}
    >
      <Sun
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn(mark, light && 'scale-0 -rotate-90')}
      />
      <Moon
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn(mark, !light && 'scale-0 rotate-90')}
      />
    </button>
  );
}
