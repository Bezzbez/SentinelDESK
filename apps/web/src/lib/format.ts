import type { Role } from '@sentineldesk/contracts';

export const roleName: Record<Role, string> = {
  admin: 'Admin',
  manager: 'Manager',
  member: 'Member',
};
/** docs/permissions.md, "Roles". */
export const roleAbout: Record<Role, string> = {
  admin: 'Runs the organization: people, roles and settings.',
  manager: 'Sees the details of everyone here, without changing them.',
  member: 'Sees the names and roles of everyone here.',
};
export const withArticle: Record<Role, string> = {
  admin: 'an admin',
  manager: 'a manager',
  member: 'a member',
};

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const dayAndYear = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const dayNumber = (date: Date) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;

/** "Today, 14:05", "Tomorrow, 09:00", "21 Dec" or "3 Nov 2025", in the reader's own time zone. */
export function moment(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const away = dayNumber(date) - dayNumber(now);
  if (away === 0) return `Today, ${time.format(date)}`;
  if (away === -1) return `Yesterday, ${time.format(date)}`;
  if (away === 1) return `Tomorrow, ${time.format(date)}`;
  return (date.getFullYear() === now.getFullYear() ? day : dayAndYear).format(date);
}

/** "24 Dec 2026, 14:05", in the time zone it is asked for. */
export const fullMoment = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));

export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.at(-1) : undefined;
  return [words[0], last]
    .map((word) => Array.from(word ?? '')[0] ?? '')
    .join('')
    .toUpperCase();
}

const browsers: [RegExp, string][] = [
  [/Edg\//, 'Edge'],
  [/OPR\//, 'Opera'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const systems: [RegExp, string][] = [
  [/iPhone|iPad/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X/, 'macOS'],
  [/Linux/, 'Linux'],
];
const match = (list: [RegExp, string][], text: string) =>
  list.find(([pattern]) => pattern.test(text))?.[1];

/** "Chrome on Windows" from what the browser says about itself. */
export function device(userAgent: string): string {
  const browser = match(browsers, userAgent) ?? 'Unknown browser';
  const system = match(systems, userAgent);
  return system ? `${browser} on ${system}` : browser;
}
