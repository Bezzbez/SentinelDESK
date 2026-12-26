import { SearchIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useHydrated } from '@/lib/use-hydrated';
import { onMac } from './shortcuts';

interface Props {
  onSearch: (from: HTMLElement) => void;
  /** With its name and its keys beside it, for the sidebar. */
  spelledOut?: boolean;
}

export function SearchButton({ onSearch, spelledOut }: Props) {
  // The server cannot know the keyboard, so it writes what most people have.
  const mac = useHydrated() && onMac();
  return (
    <button
      type="button"
      aria-label="Search"
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      onClick={(event) => onSearch(event.currentTarget)}
      className={cn(
        'flex min-h-11 shrink-0 items-center rounded-lg font-medium text-soft transition-colors duration-fast hover:text-ink',
        spelledOut
          ? 'gap-3 border border-field bg-bg px-3 hover:border-blue'
          : 'size-11 justify-center tight:size-touch tight:min-h-touch',
      )}
    >
      <SearchIcon aria-hidden="true" strokeWidth={1.75} className="size-5 shrink-0" />
      {spelledOut && (
        <>
          Search
          <kbd aria-hidden="true" className="ml-auto font-sans text-xs whitespace-nowrap">
            {mac ? '⌘ K' : 'Ctrl K'}
          </kbd>
        </>
      )}
    </button>
  );
}
