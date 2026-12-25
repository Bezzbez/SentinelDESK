import type { FindingTrend } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { dayText } from '@/lib/days';
import { noun } from '@/lib/words';
import { trendQuery } from '../findings/queries';
import { useOrganization } from '../shell/organization';
import { boxStyle } from './box';

type Week = FindingTrend['weeks'][number];

/** With fewer weeks, a chart would show a direction that nobody can know yet. */
const fewestWeeks = 4;
/** A median of one or two is only that one. */
const fewestClosed = 3;

/** Whether findings are closed as fast as they are opened, for those the reader can see. */
export function Trend() {
  const { slug: org } = useOrganization();
  const { data, error, refetch } = useQuery(trendQuery(org));
  return (
    <section aria-labelledby="trend" className={cn(boxStyle, 'min-w-0')}>
      <h2 id="trend" className="px-3 pt-2 pb-1 text-xl">
        Opened and closed
      </h2>
      <div className="grid gap-3 px-3 pb-2">
        {data ? (
          <Loaded trend={data} />
        ) : error ? (
          <div role="alert" className="grid justify-items-start gap-2 text-sm">
            <p className="text-soft">The weeks could not be loaded. {error.message}</p>
            <Button look="quiet" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <p role="status" className="animate-late text-sm text-soft">
            Loading the weeks
          </p>
        )}
      </div>
    </section>
  );
}

function Loaded({ trend: { open, weeks, closing } }: { trend: FindingTrend }) {
  if (weeks.length < fewestWeeks)
    return (
      <p className="text-sm text-soft">
        It is too early for a trend. After {fewestWeeks} weeks of work here, you see how many
        findings were opened and closed in each.
      </p>
    );
  const quiet = weeks.every(({ opened, closed }) => !opened && !closed);
  return (
    <>
      <p className="text-sm text-soft">Findings you can see, in the last {weeks.length} weeks</p>
      {quiet ? (
        <p className="text-sm">None was opened or closed.</p>
      ) : (
        <>
          <Chart weeks={weeks} />
          <Numbers weeks={weeks} />
        </>
      )}
      <dl className="grid gap-1 text-sm">
        <div className="flex items-baseline gap-2">
          <dt className="order-2 text-soft">open now</dt>
          <dd className="font-head text-xl font-semibold">{open}</dd>
        </div>
        {closing.medianDays !== null && closing.count >= fewestClosed && (
          <div className="flex items-baseline gap-2">
            <dt className="order-2 text-soft">
              {noun(daysIn(closing.medianDays), 'day')} to close, the median of {closing.count}
            </dt>
            <dd className="font-head text-xl font-semibold whitespace-nowrap">
              {closing.medianDays < 1 ? 'Under 1' : daysIn(closing.medianDays)}
            </dd>
          </div>
        )}
      </dl>
      {closing.count < fewestClosed && !quiet && (
        <p className="text-sm text-soft">
          {closing.count ? `Only ${closing.count}` : 'None'} closed, too few to say how long it
          usually takes.
        </p>
      )}
    </>
  );
}

const daysIn = (days: number) => Math.max(1, Math.round(days));

const half = 56;
const barWidth = 12;
/** One is always tall enough to notice, and the tallest of both kinds fills its half. */
const heightOf = (n: number, most: number) => (n ? Math.max(4, (n / most) * half) : 0);
const at = (i: number, of: number) => `${((i + 0.5) / of) * 100}%`;

/** For the eyes only: the table below it says the same. Both halves have one scale. */
function Chart({ weeks }: { weeks: Week[] }) {
  const [pointed, setPointed] = useState<number>();
  const mostOpened = Math.max(...weeks.map(({ opened }) => opened));
  const mostClosed = Math.max(...weeks.map(({ closed }) => closed));
  const most = Math.max(mostOpened, mostClosed);
  const shown = pointed ?? weeks.length - 1;
  const { startsOn, opened, closed } = weeks[shown]!;
  const bars = (which: 'opened' | 'closed') =>
    weeks.map((week, i) => {
      const height = heightOf(week[which], most);
      return (
        height > 0 && (
          // Longer than the half by its corners, which the edge of the half cuts off.
          <rect
            key={week.startsOn}
            x={at(i, weeks.length)}
            y={which === 'opened' ? half - height : -4}
            width={barWidth}
            height={height + 4}
            rx={4}
            transform={`translate(${-barWidth / 2})`}
          />
        )
      );
    });

  return (
    <div aria-hidden="true" className="grid gap-1 text-xs text-soft">
      <Kind className="fill-field forced-colors:fill-[CanvasText]">
        Opened{mostOpened > 0 && `, at most ${mostOpened} a week`}
      </Kind>
      <svg
        height={half * 2 + 1}
        className="w-full"
        onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setPointed(undefined)}
      >
        {weeks.map((week, i) => (
          // The whole height answers, so nobody has to hit a thin bar.
          <rect
            key={week.startsOn}
            x={`${(i / weeks.length) * 100}%`}
            width={`${100 / weeks.length}%`}
            height="100%"
            onPointerEnter={() => setPointed(i)}
            className={cn(
              'fill-transparent',
              i === pointed && 'fill-line/70 forced-colors:stroke-[Highlight]',
            )}
          />
        ))}
        <g className="pointer-events-none">
          <svg height={half} className="fill-field forced-colors:fill-[CanvasText]">
            {bars('opened')}
          </svg>
          <svg y={half + 1} height={half} className="fill-blue forced-colors:fill-[Highlight]">
            {bars('closed')}
          </svg>
          <rect
            y={half}
            width="100%"
            height={1}
            className="fill-soft forced-colors:fill-[CanvasText]"
          />
        </g>
      </svg>
      <p className="flex justify-between gap-3">
        <span>{dayText(weeks[0]!.startsOn)}</span>
        <span>This week</span>
      </p>
      <Kind className="fill-blue forced-colors:fill-[Highlight]">
        Closed{mostClosed > 0 && `, at most ${mostClosed} a week`}
      </Kind>
      <p className="mt-1 text-sm">
        {shown === weeks.length - 1 ? 'This week' : `Week of ${dayText(startsOn)}`}:{' '}
        <span className="font-medium whitespace-nowrap text-ink">
          {opened} opened, {closed} closed
        </span>
      </p>
    </div>
  );
}

/** The same mark as in the chart, beside its name. */
const Kind = ({ className, children }: { className: string; children: ReactNode }) => (
  <p className="flex items-center gap-2">
    <svg viewBox="0 0 10 10" className={cn('size-2.5 shrink-0', className)}>
      <rect width="10" height="10" rx="3" />
    </svg>
    <span>{children}</span>
  </p>
);

function Numbers({ weeks }: { weeks: Week[] }) {
  const cell = 'py-1 pl-3 text-right tabular-nums';
  return (
    <details className="group text-sm">
      <summary className="-mx-3 flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 font-medium text-blue hover:underline [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform duration-150 group-open:rotate-90"
        />
        Every week as a table
      </summary>
      {/* Only very large text on a phone needs more room than there is. */}
      <div className="overflow-x-auto">
        <table aria-label="Findings opened and closed in each week" className="w-full">
          <thead className="text-soft">
            <tr>
              <th scope="col" className="py-1 text-left font-normal">
                Week of
              </th>
              <th scope="col" className={cn(cell, 'font-normal')}>
                Opened
              </th>
              <th scope="col" className={cn(cell, 'font-normal')}>
                Closed
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.toReversed().map(({ startsOn, opened, closed }, i) => (
              <tr key={startsOn} className="border-t border-line">
                <th scope="row" className="py-1 text-left font-normal">
                  {dayText(startsOn)}
                  {i === 0 && ', until today'}
                </th>
                <td className={cell}>{opened}</td>
                <td className={cell}>{closed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
