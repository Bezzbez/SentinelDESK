/** What was typed, word by word. A row is found when every word is somewhere in it. */
export const wordsOf = (search = '') => [...new Set(search.split(/\s+/).filter(Boolean))];

/** Part of a text in any case. Prisma leaves the wildcards of LIKE as they are. */
export const contains = (word: string) =>
  ({ contains: word.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }) as const;
