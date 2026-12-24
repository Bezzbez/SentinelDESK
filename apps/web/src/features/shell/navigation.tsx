'use client';

import type { Me } from '@sentineldesk/contracts';
import {
  Building2,
  CircleUserRound,
  Folder,
  ListChecks,
  SlidersHorizontal,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { Hexagon } from '@/components/brand/hexagon';
import { cn } from '@/lib/cn';
import { roleName } from '@/lib/format';
import { peoplePath, platformPath, projectsPath, settingsPath, tasksPath } from '@/lib/paths';
import type { MyOrganization } from './organization';
import { OrganizationSwitcher } from './organization-switcher';
import { SignOutButton } from './sign-out-button';

interface Props {
  me: Me;
  current?: MyOrganization;
}

interface Place {
  href: string;
  name: string;
  Icon: LucideIcon;
}

/** Only pages that have something for this person. The API decides what they may do there. */
function placesFor({ me, current }: Props): Place[] {
  const places: Place[] = [];
  if (current)
    places.push(
      { href: projectsPath(current.slug), name: 'Projects', Icon: Folder },
      { href: tasksPath(current.slug), name: 'Tasks', Icon: ListChecks },
      { href: peoplePath(current.slug), name: 'People', Icon: UsersRound },
      { href: settingsPath(current.slug), name: 'Settings', Icon: SlidersHorizontal },
    );
  if (me.user.isPlatformAdmin)
    places.push({ href: platformPath, name: 'Organizations', Icon: Building2 });
  return places;
}

function PlaceLink({ place, className }: { place: Place; className: string }) {
  const path = usePathname();
  const here = path === place.href || path.startsWith(`${place.href}/`);
  return (
    <Link
      href={place.href}
      aria-current={here ? 'page' : undefined}
      className={cn(
        'group flex min-h-11 items-center rounded-lg font-medium text-soft hover:text-ink aria-[current]:bg-line aria-[current]:text-ink',
        className,
      )}
    >
      <place.Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-5 shrink-0 group-aria-[current]:text-blue"
      />
      {place.name}
    </Link>
  );
}

export function Sidebar({ me, current }: Props) {
  const role = current && roleName[current.role];
  return (
    <div className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto border-r border-line bg-panel px-3.5 py-5 md:flex">
      <p className="flex items-center gap-2.5 px-2 font-head font-bold">
        <Hexagon />
        SentinelDesk
      </p>
      {current && <OrganizationSwitcher current={current} all={me.organizations} />}
      <nav aria-label="Main" className="grid gap-1">
        {placesFor({ me, current }).map((place) => (
          <PlaceLink key={place.href} place={place} className="gap-3 px-3" />
        ))}
      </nav>
      <div className="mt-auto grid gap-1 border-t border-line pt-4">
        <Link
          href="/account"
          className="flex min-h-13 items-center gap-2.5 rounded-lg px-2 hover:bg-line aria-[current]:bg-line"
          aria-current={usePathname() === '/account' ? 'page' : undefined}
        >
          <Avatar name={me.user.name} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-medium">{me.user.name}</span>
            <span className="block text-xs text-soft">
              Account{role && `, ${role.toLowerCase()}`}
            </span>
          </span>
        </Link>
        <SignOutButton className="justify-start px-3" />
      </div>
    </div>
  );
}

/** Phones and small tablets: who and where above, places below. */
export function TopBar({ me, current }: Props) {
  return (
    <header className="flex items-center gap-2 border-b border-line bg-panel px-4 py-2 md:hidden">
      <Hexagon />
      <div className="min-w-0 flex-1">
        {current ? (
          <OrganizationSwitcher current={current} all={me.organizations} />
        ) : (
          <span className="font-head font-bold">SentinelDesk</span>
        )}
      </div>
      <Link
        href="/account"
        aria-label="Account"
        aria-current={usePathname() === '/account' ? 'page' : undefined}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-soft hover:text-ink aria-[current]:bg-line aria-[current]:text-ink"
      >
        <CircleUserRound aria-hidden="true" strokeWidth={1.75} className="size-5" />
      </Link>
      <SignOutButton className="px-2" />
    </header>
  );
}

export function BottomBar(props: Props) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 flex gap-1 border-t border-line bg-panel px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] md:hidden"
    >
      {placesFor(props).map((place) => (
        <PlaceLink
          key={place.href}
          place={place}
          className="min-h-13 flex-auto flex-col justify-center gap-0.5 text-xs"
        />
      ))}
    </nav>
  );
}
