/** Dates without a time are "YYYY-MM-DD" outside the database and midnight UTC inside it. */
export const toDay = (date: Date) => date.toISOString().slice(0, 10);
export const fromDay = (day: string) => new Date(`${day}T00:00:00Z`);

export const addDays = (day: string, days: number) =>
  toDay(new Date(fromDay(day).getTime() + days * 86_400_000));

/** Today's date where the organization is. Decides what is late. */
export const todayIn = (timeZone: string, now = new Date()) =>
  // Swedish writes dates as YYYY-MM-DD.
  new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(now);

/**
 * The moment a day begins there. Clocks can skip midnight or a whole day, so this looks for the
 * first moment whose date has reached the day. Nothing is older than SentinelDesk, so days
 * outside these years are moved to the nearest end.
 */
export function startOfDay(day: string, timeZone: string): Date {
  const wanted = day < '2000-01-01' ? '2000-01-01' : day > '9000-01-01' ? '9000-01-01' : day;
  const dates = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' });
  const hours = (n: number) => n * 3_600_000;
  // Time zones run from 14 hours ahead of UTC to 12 behind. One day more covers a skipped day.
  let before = fromDay(wanted).getTime() - hours(15);
  let reached = fromDay(wanted).getTime() + hours(37);
  while (reached - before > 1) {
    const middle = Math.floor((before + reached) / 2);
    if (dates.format(middle) >= wanted) reached = middle;
    else before = middle;
  }
  return new Date(reached);
}
