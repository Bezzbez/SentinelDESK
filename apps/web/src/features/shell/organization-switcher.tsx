'use client';

import { Check, ChevronsUpDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { roleName } from '@/lib/format';
import { homePath } from '@/lib/paths';
import type { MyOrganization } from '@/lib/organization';

/** The name of the organization. It becomes a menu for people who have more than one. */
export function OrganizationSwitcher({
  current,
  all,
}: {
  current: MyOrganization;
  all: MyOrganization[];
}) {
  const router = useRouter();
  if (all.length < 2)
    return (
      <p className="line-clamp-2 px-2 leading-tight font-medium wrap-anywhere">{current.name}</p>
    );

  return (
    <Menu>
      <MenuTrigger className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-bg px-3 text-left tight:min-h-touch tight:gap-1 tight:px-1.5 font-medium hover:border-blue">
        <span className="sr-only">Organization: </span>
        <span className="line-clamp-2 min-w-0 flex-1 py-1.5 leading-tight wrap-anywhere">
          {current.name}
        </span>
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-soft" />
      </MenuTrigger>
      <MenuContent align="start" className="max-w-[calc(100vw-1.5rem)]">
        {all.map((organization) => (
          <MenuItem
            key={organization.slug}
            onSelect={() => router.push(homePath(organization.slug))}
          >
            <span className="min-w-0 flex-1 py-1.5 leading-tight">
              <span className="block wrap-anywhere">{organization.name}</span>
              <span className="block text-xs text-soft">{roleName[organization.role]}</span>
            </span>
            {organization.slug === current.slug && (
              <Check aria-label="Open now" className="size-4 shrink-0 text-blue" />
            )}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
