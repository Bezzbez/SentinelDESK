'use client';

import { DropdownMenu } from 'radix-ui';
import { useState, type ComponentProps } from 'react';
import { lastInputWasKey } from '@/lib/by-key';
import { cn } from '@/lib/cn';

/** Not modal: the page behind stays usable, and a dialog can open from an item. */
export const Menu = (props: ComponentProps<typeof DropdownMenu.Root>) => (
  <DropdownMenu.Root modal={false} {...props} />
);
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({ className, ...rest }: ComponentProps<typeof DropdownMenu.Content>) {
  return (
    <DropdownMenu.Portal>
      <Opened className={className} {...rest} />
    </DropdownMenu.Portal>
  );
}

/** Grows out of its button. */
function Opened({ className, ...rest }: ComponentProps<typeof DropdownMenu.Content>) {
  const [atOnce] = useState(lastInputWasKey);
  return (
    <DropdownMenu.Content
      sideOffset={6}
      collisionPadding={12}
      className={cn(
        'z-10 min-w-52 rounded-xl border border-field bg-navy p-1.5 shadow-xl shadow-bg',
        !atOnce && 'animate-open origin-(--radix-dropdown-menu-content-transform-origin)',
        className,
      )}
      {...rest}
    />
  );
}

export function MenuItem({ className, ...rest }: ComponentProps<typeof DropdownMenu.Item>) {
  return (
    <DropdownMenu.Item
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 outline-none data-highlighted:bg-line',
        className,
      )}
      {...rest}
    />
  );
}
