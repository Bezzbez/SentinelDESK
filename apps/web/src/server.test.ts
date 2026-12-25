import { describe, expect, it } from 'vitest';
import { allowedMethods, visitorAddress } from '../server.mjs';

describe('visitorAddress', () => {
  it('ignores what the visitor claims when nothing stands in front', () => {
    expect(visitorAddress('203.0.113.9', '198.51.100.7', 0)).toBe('198.51.100.7');
    expect(visitorAddress(undefined, '198.51.100.7', 0)).toBe('198.51.100.7');
  });
  it('takes only the address our own proxies added', () => {
    expect(visitorAddress('1.1.1.1, 198.51.100.7', '10.0.0.1', 1)).toBe('198.51.100.7');
    expect(visitorAddress('1.1.1.1, 198.51.100.7, 10.0.0.2', '10.0.0.1', 2)).toBe('198.51.100.7');
  });
  it('falls back to the connection when the header is missing or short', () => {
    expect(visitorAddress('', '10.0.0.1', 1)).toBe('10.0.0.1');
    expect(visitorAddress('1.1.1.1', '10.0.0.1', 2)).toBe('10.0.0.1');
  });
  it('drops the port and anything that is not an address', () => {
    expect(visitorAddress('198.51.100.7:4242', '10.0.0.1', 1)).toBe('198.51.100.7');
    expect(visitorAddress('[2001:db8::7]:4242', '10.0.0.1', 1)).toBe('2001:db8::7');
    expect(visitorAddress('2001:db8::7', '10.0.0.1', 1)).toBe('2001:db8::7');
    expect(visitorAddress('somewhere', '10.0.0.1', 1)).toBe('10.0.0.1');
  });
});

it('pages can only be read, and nothing takes TRACE', () => {
  expect(allowedMethods('/sign-in')).toEqual(['GET', 'HEAD']);
  expect(allowedMethods('/apish')).toEqual(['GET', 'HEAD']);
  expect(allowedMethods('/api/v1/me')).toContain('PATCH');
  expect(allowedMethods('/api/v1/me')).not.toContain('TRACE');
});
