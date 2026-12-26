import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { fullMoment } from '@/lib/format';
import { OnYourClock } from './moment';

afterEach(cleanup);

const at = '2026-12-25T21:34:00.000Z';
const here = new Intl.DateTimeFormat().resolvedOptions().timeZone;
const text = (zone: string) => {
  const { container } = render(<OnYourClock at={at} zone={zone} />);
  return container.textContent;
};

test('tells the time here only when it is another one than there', () => {
  expect(text(here)).toBe('');
  // Whatever the zone of this computer is, one of these is far away from it.
  const others = ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'].filter(
    (zone) => fullMoment(at, zone) !== fullMoment(at, here),
  );
  expect(others.length).toBeGreaterThan(0);
  for (const zone of others) {
    const [day, time] = fullMoment(at, here).split(', ');
    const sameDay = fullMoment(at, zone).startsWith(`${day},`);
    expect(text(zone)).toBe(`${sameDay ? time : fullMoment(at, here)} for you`);
  }
});
