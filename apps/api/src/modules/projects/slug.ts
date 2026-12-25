import { randomInt } from 'node:crypto';

/** Letters that stay whole when accents are taken off. */
const spelled: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ł: 'l',
  ı: 'i',
};
/** The start of an address: at most 50 characters, so that the end still fits after it. */
export function slugFrom(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[ßæœøđðþłı]/g, (letter) => spelled[letter]!)
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50)
    .replace(/^-+|-+$/g, '');
  return slug || 'project';
}

/** Without vowels, so that they never spell a word, and without letters that look like digits. */
const signs = 'bcdfghjkmnpqrstvwxz23456789';

/**
 * Such as tenant-isolation-7k2m. Every address ends like this, whether or not the name is taken:
 * otherwise a short one would tell that no hidden project has this name. It also never equals a
 * word that the web app uses next to the addresses of projects, such as "new".
 */
export const addressFrom = (name: string): string =>
  `${slugFrom(name)}-${Array.from({ length: 4 }, () => signs[randomInt(signs.length)]).join('')}`;
