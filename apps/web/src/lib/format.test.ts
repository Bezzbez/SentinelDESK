import { expect, test } from 'vitest';
import { device, initials, moment } from './format';

test('moments near now are named, others get a date', () => {
  const now = new Date(2026, 11, 24, 14, 0);
  const at = (...parts: [number, number, number, number, number]) =>
    moment(new Date(...parts).toISOString(), now);
  expect(at(2026, 11, 24, 9, 5)).toBe('Today, 09:05');
  expect(at(2026, 11, 23, 23, 59)).toBe('Yesterday, 23:59');
  expect(at(2026, 11, 25, 0, 1)).toBe('Tomorrow, 00:01');
  expect(at(2026, 11, 21, 12, 0)).toBe('21 Dec');
  expect(at(2025, 10, 3, 12, 0)).toBe('3 Nov 2025');
});

test('initials use the first and last word', () => {
  expect(initials('Mara Lindqvist')).toBe('ML');
  expect(initials('  ana maria de souza ')).toBe('AS');
  expect(initials('Cher')).toBe('C');
});

test('devices are named by browser and system', () => {
  const edge = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0';
  const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19 Safari/604.1';
  expect(device(edge)).toBe('Edge on Windows');
  expect(device(phone)).toBe('Safari on iOS');
  expect(device('')).toBe('Unknown browser');
});
