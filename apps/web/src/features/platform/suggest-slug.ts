const longest = 60;
/** Letters that do not split into a plain letter and an accent. */
const plain: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ł: 'l' };

/** "Malmö Stål & Co." becomes "malmo-stal-co". May be empty, such as for a name in Chinese. */
export function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[ßæœøđł]/g, (letter) => plain[letter] ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, longest)
    .replace(/-$/, '');
}
