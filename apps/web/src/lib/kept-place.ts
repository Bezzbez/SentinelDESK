import type { Me } from '@sentineldesk/contracts';
import { z } from 'zod';
import { homePath, platformPath } from './paths';

/**
 * The page someone wanted when they had to sign in first. It stays in this tab and is never read
 * from an address, so no link can send anyone to a page of its choice.
 */
const key = 'sentineldesk.place';
const lifetime = 30 * 60_000;
const Kept = z.strictObject({ path: z.string().startsWith('/'), until: z.number() });

const within = (path: string, place: string) =>
  path === place || path.startsWith(`${place}/`) || path.startsWith(`${place}?`);

export function keepPlace({ pathname, search }: Pick<Location, 'pathname' | 'search'> = location) {
  if (!['/o', '/account', platformPath].some((place) => within(pathname, place))) return;
  const kept: z.input<typeof Kept> = { path: pathname + search, until: Date.now() + lifetime };
  window.sessionStorage.setItem(key, JSON.stringify(kept));
}

export const forgetPlace = () => window.sessionStorage.removeItem(key);

/** The kept page, if it is one of this person's. Someone else may have signed in here. */
export function keptPlace({ user, organizations }: Me): string | null {
  const kept = Kept.safeParse(parse(window.sessionStorage.getItem(key)));
  if (!kept.success || kept.data.until < Date.now()) return null;
  const { path } = kept.data;
  const theirs = [
    '/account',
    ...(user.isPlatformAdmin ? [platformPath] : []),
    ...organizations.map(({ slug }) => homePath(slug)),
  ];
  return theirs.some((place) => within(path, place)) ? path : null;
}

function parse(text: string | null): unknown {
  try {
    return JSON.parse(text ?? '');
  } catch {
    return null;
  }
}
