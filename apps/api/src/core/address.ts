import { isIP } from 'node:net';

/**
 * What an address counts as in the rate limits. One home connection usually owns a whole
 * IPv6 /64, so those addresses share one limit.
 */
export function networkOf(address: string): string {
  const plain = address.replace(/%.*$/, '');
  if (isIP(plain) === 4) return plain;
  if (isIP(plain) !== 6) return 'unknown';
  // The URL parser writes every IPv6 address in one shortest form.
  const [head = '', tail] = new URL(`http://[${plain}]`).hostname.slice(1, -1).split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const parts = [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
  // An IPv4 address written as IPv6, which is how Node reports one on a shared socket.
  if (parts.slice(0, 5).every((part) => part === '0') && parts[5] === 'ffff')
    return parts
      .slice(6)
      .flatMap((part) => [parseInt(part, 16) >> 8, parseInt(part, 16) & 255])
      .join('.');
  return `${parts.slice(0, 4).join(':')}::/64`;
}
