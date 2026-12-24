import { expect, test } from 'vitest';
import { dayFrom, dayNumber, dayText, todayIn } from './days';

test('a date stays the same day in every time zone', () => {
  const before = process.env.TZ;
  for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Europe/Stockholm']) {
    process.env.TZ = zone;
    expect(dayText('2027-01-01', 2027)).toBe('1 Jan');
    expect(dayText('2027-01-01', 2026)).toBe('1 Jan 2027');
    expect(dayFrom(dayNumber('2027-03-28') + 1)).toBe('2027-03-29');
  }
  process.env.TZ = before;
});

test('today is the day at the organization, not at the reader', () => {
  const now = new Date('2026-12-24T23:30:00Z');
  expect(todayIn('Europe/Stockholm', now)).toBe('2026-12-25');
  expect(todayIn('America/New_York', now)).toBe('2026-12-24');
});
