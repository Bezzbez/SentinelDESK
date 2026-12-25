import { type FindingTrend, trendWeeks } from '@sentineldesk/contracts';
import { Prisma, type TenantDb } from '@sentineldesk/database';
import { addDays, fromDay, startOfDay, todayIn } from '../../core/dates';
import { type Context, currentCaller } from '../projects/access';
import { matching } from './repository';

/** The Monday of the week that a day is in. */
const mondayOf = (day: string) => addDays(day, -((fromDay(day).getUTCDay() + 6) % 7));

/** The Mondays of the last weeks, without those from before the organization existed. */
export function weeksUntil(today: string, firstDay: string): string[] {
  const now = mondayOf(today);
  const first = mondayOf(firstDay);
  return Array.from({ length: trendWeeks }, (_, i) =>
    addDays(now, 7 * (i + 1 - trendWeeks)),
  ).filter((monday) => monday >= first || monday === now);
}

/**
 * Each time a finding was opened, and when that ended: one row for each cycle. The first begins
 * when the finding was added. A later one begins when the finding was reopened, which wrote down
 * its owner for the new cycle in the same step. It ends with the closure, or with the retest that
 * passed: when a second person had to confirm that one, at the moment they did (R11).
 */
const cyclesOf = (organizationId: string, ids: string[]) => Prisma.sql`
  select c.opened_at, coalesce(
    (select max(x.at) from closure x
      where x.organization_id = f.organization_id and x.finding_id = f.id and x.cycle = c.cycle),
    (select max(coalesce(second.at, r.at)) from retest r
      left join retest_confirmation second on second.organization_id = r.organization_id
        and second.finding_id = r.finding_id and second.retest_id = r.id
      where r.organization_id = f.organization_id and r.finding_id = f.id and r.cycle = c.cycle
        and r.result = 'passed' and second.confirmed is not false
        -- One that passed but still waits for the second person has not closed anything yet.
        and (c.cycle < f.cycle or f.status = 'closed'))
  ) as closed_at
  from finding f
  cross join lateral (
    select 1 as cycle, f.created_at as opened_at
    union all
    select i.cycle, min(i.created_at) from finding_involvement i
    where i.organization_id = f.organization_id and i.finding_id = f.id and i.cycle > 1
    group by i.cycle
  ) c
  where f.organization_id = ${organizationId}::uuid and f.id = any(${ids}::uuid[])`;

/** `starts` are the first moments of the weeks, in order. The last week has not ended. */
const countWeeks = (db: TenantDb, cycles: Prisma.Sql, starts: string[]) =>
  db.$queryRaw<{ week: number; opened: number; closed: number }[]>`
    select width_bucket(e.at, ${starts}::timestamptz[]) as week,
      count(*) filter (where e.opens)::int as opened,
      count(*) filter (where not e.opens)::int as closed
    from (${cycles}) c
    cross join lateral (values (c.opened_at, true), (c.closed_at, false)) e (at, opens)
    where e.at >= ${starts[0]}::timestamptz
    group by 1`;

const timeToClose = (db: TenantDb, cycles: Prisma.Sql, since: string) =>
  db.$queryRaw<{ count: number; seconds: number | null }[]>`
    select count(*)::int as count,
      percentile_cont(0.5) within group (order by extract(epoch from c.closed_at - c.opened_at)::float8)
        as seconds
    from (${cycles}) c
    where c.closed_at >= ${since}::timestamptz`;

export async function getTrend(c: Context): Promise<FindingTrend> {
  const caller = await currentCaller(c);
  const { tenant } = c;
  const organizationId = c.organization.id;
  const { timeZone, createdAt } = await tenant.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { timeZone: true, createdAt: true },
  });
  const weeks = weeksUntil(todayIn(timeZone), todayIn(timeZone, createdAt));
  const starts = weeks.map((monday) => startOfDay(monday, timeZone).toISOString());

  const seen = await tenant.finding.findMany({
    where: matching(tenant, organizationId, caller, {}),
    select: { id: true, status: true },
  });
  const cycles = cyclesOf(
    organizationId,
    seen.map(({ id }) => id),
  );
  const counted = await countWeeks(tenant, cycles, starts);
  const [closing] = await timeToClose(tenant, cycles, starts[0]!);
  const { count = 0, seconds = null } = closing ?? {};

  return {
    open: seen.filter(({ status }) => status !== 'closed').length,
    weeks: weeks.map((startsOn, i) => {
      const { opened = 0, closed = 0 } = counted.find(({ week }) => week === i + 1) ?? {};
      return { startsOn, opened, closed };
    }),
    closing: {
      count,
      medianDays: seconds === null ? null : Math.max(0, Math.round(seconds / 8_640) / 10),
    },
  };
}
