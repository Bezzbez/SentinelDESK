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
/** Addresses the web app uses, or may want, next to the ones of projects. */
const reserved = ['new', 'edit', 'active', 'completed', 'archived', 'settings'];

/** The start of an address: at most 50 characters, so that a number still fits after it. */
export function slugFrom(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[ßæœøđðþłı]/g, (letter) => spelled[letter]!)
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50)
    .replace(/^-+|-+$/g, '');
  if (!slug) return 'project';
  return slug.length < 2 || reserved.includes(slug) ? `project-${slug}` : slug;
}

/** The first free one of alpha, alpha-2, alpha-3 and so on. */
export function firstFree(slug: string, taken: Set<string>): string {
  if (!taken.has(slug)) return slug;
  let number = 2;
  while (taken.has(`${slug}-${number}`)) number++;
  return `${slug}-${number}`;
}
