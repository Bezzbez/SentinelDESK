import type { Task } from '@sentineldesk/contracts';
import { dayNumber } from '@/lib/days';

/** At most this many labels, so that long projects stay readable. */
const mostLabels = 18;
const steps = [1, 3, 6, 12];

const monthOf = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
const firstOf = (month: number) =>
  dayNumber(
    `${String(Math.floor(month / 12)).padStart(4, '0')}-${String((month % 12) + 1).padStart(2, '0')}-01`,
  );
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

export interface Scale {
  /** Where each label starts, in percent of the width. */
  labels: { name: string; at: number }[];
  /** Where a day starts, in percent. The end of a task is the start of the day after it. */
  at: (day: string, after?: number) => number;
}

type Spans = Pick<Task, 'startsOn' | 'endsOn'> & { findings?: Task['findings'] };

/** The time between the first and the last task, in whole months. `today` is always on it. */
export function scaleFor(tasks: Spans[], today: string): Scale {
  const days = [
    today,
    ...tasks.flatMap(({ startsOn, endsOn, findings }) => [
      startsOn,
      endsOn,
      // A finding can be due before its task even starts.
      ...(findings?.conflictOn ? [findings.conflictOn] : []),
    ]),
  ].sort();
  const first = monthOf(days[0] ?? today);
  const last = monthOf(days.at(-1) ?? today);
  const months = last - first + 1;
  const step = steps.find((size) => months / size <= mostLabels) ?? Math.ceil(months / mostLabels);

  const start = firstOf(first);
  const width = firstOf(last + 1) - start;
  const percent = (number: number) => ((number - start) / width) * 100;

  const labels = [];
  for (let month = first; month <= last; month += step) {
    const begins = firstOf(month);
    const name = monthName.format(begins * 86_400_000);
    const withYear = month === first || month % 12 < step;
    labels.push({
      name: withYear ? `${name} ${Math.floor(month / 12)}` : name,
      at: percent(begins),
    });
  }
  return { labels, at: (day, after = 0) => percent(dayNumber(day) + after) };
}
