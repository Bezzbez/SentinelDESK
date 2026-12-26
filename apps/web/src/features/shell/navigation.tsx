'use client';

import type { Me } from '@sentineldesk/contracts';
import {
  Building2,
  CircleUserRound,
  Ellipsis,
  Folder,
  House,
  ListChecks,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { ThemeButton } from '@/components/theme-button';
import { Hexagon } from '@/components/brand/hexagon';
import { Logo } from '@/components/brand/logo';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { roleName } from '@/lib/format';
import {
  auditPath,
  findingsPath,
  homePath,
  peoplePath,
  platformPath,
  projectsPath,
  settingsPath,
  tasksPath,
} from '@/lib/paths';
import { SearchButton } from '../search/search-button';
import { BellLink } from './bell';
import type { MyOrganization } from '@/lib/organization';
import { OrganizationSwitcher } from './organization-switcher';
import { SignOutButton, SignOutItem } from './sign-out-button';

interface Props {
  me: Me;
  current?: MyOrganization;
}

interface Place {
  href: string;
  name: string;
  /** For the bar at the bottom of a phone, when the name is too long for it. */
  short?: string;
  Icon: LucideIcon;
  /** Every other page of the organization is below this address, so only the page itself counts. */
  exact?: boolean;
}

/** Only pages that have something for this person. The API decides what they may do there. */
function placesFor({ me, current }: Props): Place[] {
  const places: Place[] = [];
  if (current)
    places.push(
      {
        href: homePath(current.slug),
        name: 'Command center',
        short: 'Home',
        Icon: House,
        exact: true,
      },
      { href: projectsPath(current.slug), name: 'Projects', Icon: Folder },
      { href: tasksPath(current.slug), name: 'Tasks', Icon: ListChecks },
      { href: findingsPath(current.slug), name: 'Findings', Icon: ShieldAlert },
      { href: peoplePath(current.slug), name: 'People', Icon: UsersRound },
      { href: auditPath(current.slug), name: 'Audit trail', Icon: ScrollText },
      { href: settingsPath(current.slug), name: 'Settings', Icon: SlidersHorizontal },
    );
  if (me.user.isPlatformAdmin)
    places.push({ href: platformPath, name: 'Organizations', Icon: Building2 });
  return places;
}

const isHere = (path: string, { href, exact }: Place) =>
  path === href || (!exact && path.startsWith(`${href}/`));

const placeStyle =
  'group flex min-h-11 items-center rounded-lg font-medium text-soft transition-colors duration-fast hover:text-ink aria-[current]:bg-line aria-[current]:text-ink';

interface PlaceLinkProps {
  place: Place;
  short?: boolean;
  className: string;
}

function PlaceLink({ place, short, className }: PlaceLinkProps) {
  return (
    <Link
      href={place.href}
      aria-current={isHere(usePathname(), place) ? 'page' : undefined}
      className={cn(placeStyle, className)}
    >
      <place.Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-5 shrink-0 transition-colors duration-fast group-aria-[current]:text-blue"
      />
      <span className={cn(short && 'tight:sr-only')}>{(short && place.short) || place.name}</span>
    </Link>
  );
}

interface BarProps extends Props {
  unread: number | undefined;
  onSearch: (from: HTMLElement) => void;
}

/**
 * Every place is 2.75rem high with a gap of 0.25rem. Classes, because the server draws this too and
 * the Content Security Policy refuses style attributes in what it sends.
 */
const markerAt = [
  'translate-y-0',
  'translate-y-12',
  'translate-y-24',
  'translate-y-36',
  'translate-y-48',
  'translate-y-60',
  'translate-y-72',
  'translate-y-84',
];

/** Slides to the current place. */
function Marker({ at }: { at: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute inset-x-0 top-0 h-11 rounded-lg bg-line transition-[translate,opacity] duration-300 ease-glide',
        at < 0 ? 'opacity-0' : markerAt[at],
      )}
    />
  );
}

export function Sidebar({ me, current, unread, onSearch }: BarProps) {
  const role = current && roleName[current.role];
  const path = usePathname();
  const places = placesFor({ me, current });
  return (
    <header className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto border-r border-line bg-panel px-3.5 py-5 md:flex md:print:hidden">
      <p className="px-2">
        <Logo />
      </p>
      {current && <OrganizationSwitcher current={current} all={me.organizations} />}
      {current && <SearchButton onSearch={onSearch} spelledOut />}
      <nav aria-label="Main" className="relative grid gap-1">
        <Marker at={places.findIndex((place) => isHere(path, place))} />
        {places.map((place) => (
          <PlaceLink
            key={place.href}
            place={place}
            className="relative h-11 gap-3 px-3 aria-[current]:bg-transparent"
          />
        ))}
      </nav>
      <div className="mt-auto grid gap-1 border-t border-line pt-4">
        {current && <BellLink org={current.slug} unread={unread} spelledOut />}
        <Link
          href="/account"
          className="flex min-h-13 items-center gap-2.5 rounded-lg px-2 transition-colors duration-fast hover:bg-line aria-[current]:bg-line"
          aria-current={path === '/account' ? 'page' : undefined}
        >
          <Avatar name={me.user.name} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-medium">{me.user.name}</span>
            <span className="block text-xs text-soft">
              Account{role && `, ${role.toLowerCase()}`}
            </span>
          </span>
        </Link>
        <div className="flex">
          <SignOutButton className="flex-1 justify-start px-3" />
          <ThemeButton />
        </div>
      </div>
    </header>
  );
}

/** Phones and small tablets: who and where above, places below. */
export function TopBar({ me, current, unread, onSearch }: BarProps) {
  return (
    <header className="flex flex-wrap items-center gap-x-1 border-b border-line bg-panel px-4 py-2 tight:px-2 tight:py-1 md:hidden print:hidden">
      {/* The name of the organization takes the place of ours. */}
      {current && <Hexagon className="tight:hidden" />}
      <div className="min-w-0 flex-[1_1_7rem] tight:basis-[4.5rem]">
        {current ? <OrganizationSwitcher current={current} all={me.organizations} /> : <Logo />}
      </div>
      {/* With large text they go below the name, instead of out of the window. */}
      <div className="ml-auto flex flex-wrap justify-end">
        {current && <SearchButton onSearch={onSearch} />}
        {current && <BellLink org={current.slug} unread={unread} />}
        <Link
          href="/account"
          aria-label="Account"
          aria-current={usePathname() === '/account' ? 'page' : undefined}
          className="grid size-11 shrink-0 place-items-center tight:size-touch rounded-lg text-soft transition-colors duration-fast hover:text-ink aria-[current]:bg-line aria-[current]:text-ink"
        >
          <CircleUserRound aria-hidden="true" strokeWidth={1.75} className="size-5" />
        </Link>
        {/* Inside an organization it is under "More", where nobody hits it by accident. */}
        {!current && <SignOutButton compact className="min-w-11 px-2" />}
      </div>
    </header>
  );
}

/** What fits next to each other on the narrowest phone without cutting a name. */
const mostInBar = 5;
/** Next to very large text there is only room for the icons. The names stay for screen readers. */
const inBarStyle =
  'min-h-13 flex-1 flex-col justify-center gap-0.5 text-xs tight:min-h-touch tight:min-w-touch';

export function BottomBar(props: Props) {
  const places = placesFor(props);
  const shown = places.length > mostInBar ? places.slice(0, mostInBar - 1) : places;
  const others = places.slice(shown.length);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 flex flex-wrap gap-1 border-t border-line bg-panel px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] typing:hidden md:hidden print:hidden"
    >
      {shown.map((place) => (
        <PlaceLink key={place.href} place={place} short className={inBarStyle} />
      ))}
      {others.length > 0 && <MorePlaces places={others} />}
    </nav>
  );
}

function MorePlaces({ places }: { places: Place[] }) {
  const path = usePathname();
  return (
    <Menu>
      <MenuTrigger
        aria-current={places.some((place) => isHere(path, place)) || undefined}
        className={cn(placeStyle, inBarStyle)}
      >
        <Ellipsis
          aria-hidden="true"
          strokeWidth={1.75}
          className="size-5 shrink-0 group-aria-[current]:text-blue"
        />
        <span className="tight:sr-only">More</span>
      </MenuTrigger>
      <MenuContent side="top" align="end">
        {places.map((place) => (
          <MenuItem key={place.href} asChild>
            <Link href={place.href} aria-current={isHere(path, place) ? 'page' : undefined}>
              <place.Icon aria-hidden="true" strokeWidth={1.75} className="size-5 text-soft" />
              {place.name}
            </Link>
          </MenuItem>
        ))}
        <SignOutItem />
      </MenuContent>
    </Menu>
  );
}
