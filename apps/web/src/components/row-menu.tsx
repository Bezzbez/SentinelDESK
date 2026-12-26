'use client';

import { Ellipsis, type LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { cn } from '@/lib/cn';
import { buttonStyle } from './ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from './ui/menu';

interface Props<Action extends string> {
  /** Names the row for screen readers, such as "Actions for Jun Park". */
  label: string;
  /** Shows the word Actions at every width, not only on phones. */
  spelledOut?: boolean;
  /** Only the three dots, at every width. */
  small?: boolean;
  possible: readonly Action[];
  details: Record<Action, { name: string; Icon: LucideIcon }>;
  /** Gets the menu button too, so that a dialog can give focus back to it. */
  onAction: (action: Action, trigger: HTMLElement | null) => void;
}

/** What can be done with one row of a table. */
export function RowMenu<Action extends string>({
  label,
  spelledOut,
  small,
  possible,
  details,
  onAction,
}: Props<Action>) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Menu>
      <MenuTrigger
        ref={trigger}
        aria-label={label}
        className={cn(
          buttonStyle({ look: small ? 'plain' : 'quiet' }),
          spelledOut ? 'px-4' : 'px-3',
          !spelledOut && !small && 'max-sm:w-full',
        )}
      >
        <Ellipsis aria-hidden="true" className="size-5" />
        {!small && <span className={cn(!spelledOut && 'sm:hidden')}>Actions</span>}
      </MenuTrigger>
      <MenuContent align="end">
        {possible.map((action) => {
          const { name, Icon } = details[action];
          return (
            <MenuItem key={action} onSelect={() => onAction(action, trigger.current)}>
              <Icon aria-hidden="true" className="size-4 text-soft" />
              {name}
            </MenuItem>
          );
        })}
      </MenuContent>
    </Menu>
  );
}
