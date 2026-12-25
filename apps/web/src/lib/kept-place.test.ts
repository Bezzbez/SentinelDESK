import type { Me } from '@sentineldesk/contracts';
import { afterEach, expect, test, vi } from 'vitest';
import { forgetPlace, keepPlace, keptPlace } from './kept-place';

const me = (slugs: string[], isPlatformAdmin = false): Me => ({
  stage: 'full',
  user: { id: crypto.randomUUID(), name: 'Leo', email: 'leo@halden.example', isPlatformAdmin },
  organizations: slugs.map((slug) => ({
    name: slug,
    slug,
    role: 'member',
    membershipId: crypto.randomUUID(),
  })),
});
const keep = (pathname: string, search = '') => keepPlace({ pathname, search });
afterEach(() => {
  forgetPlace();
  vi.useRealTimers();
});

test('a wanted page is opened only for someone who belongs there', () => {
  keep('/o/halden/findings/12', '?tab=history');
  expect(keptPlace(me(['halden']))).toBe('/o/halden/findings/12?tab=history');
  expect(keptPlace(me(['norrvik']))).toBeNull();
  expect(keptPlace(me(['hal']))).toBeNull();
});

test('only pages of the app are kept, so nothing leads elsewhere', () => {
  for (const path of [
    '//evil.example',
    '/o.evil.example',
    '/sign-in',
    'https://evil.example',
    '/',
  ]) {
    keep(path);
    expect(keptPlace(me(['halden'], true)), path).toBeNull();
  }
  window.sessionStorage.setItem(
    'sentineldesk.place',
    JSON.stringify({ path: '//evil.example/o/halden', until: Date.now() + 1000 }),
  );
  expect(keptPlace(me(['halden']))).toBeNull();
});

test('it is forgotten after half an hour, and when the text is damaged', () => {
  vi.useFakeTimers();
  keep('/account');
  expect(keptPlace(me([]))).toBe('/account');
  vi.advanceTimersByTime(30 * 60_000 + 1);
  expect(keptPlace(me([]))).toBeNull();
  window.sessionStorage.setItem('sentineldesk.place', '{');
  expect(keptPlace(me([]))).toBeNull();
});
