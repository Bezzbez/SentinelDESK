const length = 86_400_000;

/**
 * Dates without a time are "YYYY-MM-DD" everywhere. They are counted and written in UTC, so that
 * the reader's own time zone never moves them to the day before.
 */
export const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / length;
export const dayFrom = (number: number) => new Date(number * length).toISOString().slice(0, 10);

const short = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const long = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "22 Jan", with the year when it is not this one. */
export const dayText = (day: string, thisYear = new Date().getUTCFullYear()) =>
  (Number(day.slice(0, 4)) === thisYear ? short : long).format(dayNumber(day) * length);

/** Today's date where the organization is. */
export const todayIn = (timeZone: string, now = new Date()) =>
  // Swedish writes dates as YYYY-MM-DD.
  new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(now);
