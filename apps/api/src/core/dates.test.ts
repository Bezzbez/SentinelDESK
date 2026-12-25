import { describe, expect, it } from 'vitest';
import { addDays, startOfDay, todayIn } from './dates';

describe('the start of a day', () => {
  it.each([
    ['2026-12-25', 'UTC', '2026-12-25T00:00:00.000Z'],
    ['2026-12-25', 'Pacific/Kiritimati', '2026-12-24T10:00:00.000Z'],
    ['2026-12-25', 'Etc/GMT+12', '2026-12-25T12:00:00.000Z'],
    ['2026-07-01', 'Europe/Stockholm', '2026-06-30T22:00:00.000Z'],
    ['2026-12-01', 'Asia/Kathmandu', '2026-11-30T18:15:00.000Z'],
    // Clocks went from 00:00 straight to 01:00.
    ['2018-11-04', 'America/Sao_Paulo', '2018-11-04T03:00:00.000Z'],
    // Samoa left this day out.
    ['2011-12-30', 'Pacific/Apia', '2011-12-30T10:00:00.000Z'],
    ['0001-01-01', 'UTC', '2000-01-01T00:00:00.000Z'],
    ['9999-12-31', 'UTC', '9000-01-01T00:00:00.000Z'],
  ])('%s in %s', (day, zone, moment) => expect(startOfDay(day, zone).toISOString()).toBe(moment));

  it.each(['Europe/Stockholm', 'America/St_Johns', 'Africa/Cairo', 'Australia/Lord_Howe'])(
    'agrees with the date in %s on every day of two years',
    (zone) => {
      for (let day = '2025-01-01'; day < '2027-01-01'; day = addDays(day, 1)) {
        const start = startOfDay(day, zone);
        expect(todayIn(zone, start)).toBe(day);
        expect(todayIn(zone, new Date(start.getTime() - 1))).toBe(addDays(day, -1));
      }
    },
  );
});
