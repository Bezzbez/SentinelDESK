/** Dates without a time are "YYYY-MM-DD" outside the database and midnight UTC inside it. */
export const toDay = (date: Date) => date.toISOString().slice(0, 10);
export const fromDay = (day: string) => new Date(`${day}T00:00:00Z`);

/** Today's date where the organization is. Decides what is late. */
export const todayIn = (timeZone: string, now = new Date()) =>
  // Swedish writes dates as YYYY-MM-DD.
  new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(now);
