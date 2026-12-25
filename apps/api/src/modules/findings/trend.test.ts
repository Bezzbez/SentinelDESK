import { type FindingTrend, findings } from '@sentineldesk/contracts';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../../test/harness';
import { addDays, startOfDay, todayIn } from '../../core/dates';
import { type Person, setMember, withOwner } from '../organizations/testing';
import { createLab, type Lab } from './testing';
import { weeksUntil } from './trend';

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
  await startedAgo(400);
});
afterAll(() => h.close());

type Finding = Awaited<ReturnType<Lab['createFinding']>>;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const daysAgo = (days: number) => hoursAgo(days * 24);

/** The API cannot change when something happened, so the tables' owner does it here. */
const move = (sql: string, values: unknown[]) => withOwner((owner) => owner.query(sql, values));
const startedAgo = (days: number) =>
  move('update organization set created_at = $2 where id = $1', [lab.org.id, daysAgo(days)]);
const opened = (finding: Finding, at: string, cycle = 1) =>
  cycle === 1
    ? move('update finding set created_at = $2 where id = $1', [finding.id, at])
    : move('update finding_involvement set created_at = $3 where finding_id = $1 and cycle = $2', [
        finding.id,
        cycle,
        at,
      ]);
const closed = async (finding: Finding, at: string, cycle = 1) => {
  for (const table of ['closure', 'retest'])
    await move(`update ${table} set at = $3 where finding_id = $1 and cycle = $2`, [
      finding.id,
      cycle,
      at,
    ]);
};

const read = (by: Person) => by.client.call('get', `${lab.base}/findings/trend`);
const trend = async (by: Person = lab.admin): Promise<FindingTrend> => {
  const res = await read(by);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return findings.trend.response.parse(res.body);
};
/** Only the weeks in which something happened, as [weeks ago, opened, closed]. */
const busy = ({ weeks }: FindingTrend) =>
  weeks.flatMap(({ opened, closed }, i) =>
    opened || closed ? [[weeks.length - 1 - i, opened, closed]] : [],
  );
const sum = ({ weeks }: FindingTrend) => [
  weeks.reduce((all, week) => all + week.opened, 0),
  weeks.reduce((all, week) => all + week.closed, 0),
];
/** Noon on the Wednesday of an earlier week, where the organization is. */
const inWeek = (weeksAgo: number, days = 2) => {
  const monday = weeksUntil(todayIn('UTC'), '2000-01-01').at(-1)!;
  return `${addDays(monday, days - 7 * weeksAgo)}T12:00:00Z`;
};

it('counts in weeks from Monday, and none from before the organization existed', () => {
  // 25 December 2026 is a Friday.
  const all = weeksUntil('2026-12-25', '2020-01-01');
  expect(all).toHaveLength(12);
  expect([all[0], all.at(-1)]).toEqual(['2026-10-05', '2026-12-21']);
  expect(weeksUntil('2026-12-27', '2020-01-01').at(-1)).toBe('2026-12-21');
  expect(weeksUntil('2026-12-28', '2020-01-01').at(-1)).toBe('2026-12-28');
  expect(weeksUntil('2026-12-25', '2026-12-13')).toEqual([
    '2026-12-07',
    '2026-12-14',
    '2026-12-21',
  ]);
  expect(weeksUntil('2026-12-25', '2026-12-25')).toEqual(['2026-12-21']);
});

describe('the trend', () => {
  it('tells when findings were opened and closed, in every way that they close', async () => {
    const fixed = await lab.createFinding();
    await lab.close(fixed);
    await opened(fixed, inWeek(5));
    await closed(fixed, inWeek(3));
    const alarm = await lab.createFinding();
    await lab.close(alarm, { kind: 'false_alarm' });
    await opened(alarm, inWeek(5));
    await closed(alarm, inWeek(4));
    // Closed by the second person, a week after the retest passed.
    const critical = await lab.createFinding({ severity: 'critical' });
    await lab.close(critical);
    await opened(critical, inWeek(5));
    await closed(critical, inWeek(3));
    await move('update retest_confirmation set at = $2 where finding_id = $1', [
      critical.id,
      inWeek(2),
    ]);
    // Neither of these has closed: one waits for the second person, one failed.
    const waits = await lab.createFinding({ severity: 'critical', status: 'retest' });
    await lab.passRetest(waits);
    await opened(waits, inWeek(1));
    const failed = await lab.createFinding({ status: 'retest' });
    await opened(failed, inWeek(1));
    const body = { result: 'failed', notes: 'Still there after the fix.' };
    expect((await lab.act(lab.auditor, failed, 'retests', body)).status).toBe(200);
    // Older than the weeks that are shown, but still open.
    await opened(await lab.createFinding(), inWeek(12));

    const answer = await trend();
    expect(busy(answer)).toEqual([
      [5, 3, 0],
      [4, 0, 1],
      [3, 0, 1],
      [2, 0, 1],
      [1, 2, 0],
    ]);
    expect(answer.open).toBe(3);
    expect(answer.closing).toEqual({ count: 3, medianDays: 14 });
  });

  it('counts a finding again when it is reopened, from that day on', async () => {
    const finding = await lab.createFinding();
    await lab.close(finding);
    const again = await lab.act(lab.manager, finding, 'reopen', { reason: 'The problem is back.' });
    expect(again.status).toBe(200);
    await opened(finding, inWeek(9));
    await closed(finding, inWeek(7));
    await opened(finding, inWeek(3, 0), 2);
    expect(busy(await trend())).toEqual([
      [9, 1, 0],
      [7, 0, 1],
      [3, 1, 0],
    ]);
    expect(await trend()).toMatchObject({ open: 1, closing: { count: 1, medianDays: 14 } });

    const body = { kind: 'accepted_risk', reason: 'Decided in the weekly review.' };
    const reviewOn = addDays(todayIn('UTC'), 30);
    const shut = await lab.act(lab.admin, finding, 'closure', { ...body, reviewOn });
    expect(shut.status).toBe(200);
    await closed(finding, inWeek(3, 4), 2);
    expect(busy(await trend())).toEqual([
      [9, 1, 0],
      [7, 0, 1],
      [3, 1, 1],
    ]);
    // Four days the second time, and fourteen the first.
    expect(await trend()).toMatchObject({ open: 0, closing: { count: 2, medianDays: 9 } });
  });

  it('finds the week in the time zone of the organization', async () => {
    for (const timeZone of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
      await lab.inOrg((t) =>
        t.organization.update({ where: { id: lab.org.id }, data: { timeZone } }),
      );
      const { weeks } = await trend();
      const monday = weeks.at(-2)!.startsOn;
      const begins = startOfDay(monday, timeZone).getTime();
      const before = await lab.createFinding();
      await opened(before, new Date(begins - 1).toISOString());
      const after = await lab.createFinding();
      await opened(after, new Date(begins).toISOString());
      expect(busy(await trend()), timeZone).toEqual([
        [2, 1, 0],
        [1, 1, 0],
      ]);
      for (const finding of [before, after]) await opened(finding, daysAgo(300));
    }
  });

  it('is short for a young organization, and says when nothing closed', async () => {
    await startedAgo(0);
    const answer = await trend();
    expect(answer.weeks).toHaveLength(1);
    expect(answer).toMatchObject({ open: 0, closing: { count: 0, medianDays: null } });
  });

  it('takes the same number of queries, however many findings', async () => {
    const query = vi.spyOn(pg.Client.prototype, 'query');
    const count = async () => {
      query.mockClear();
      const answer = await trend();
      return { open: answer.open, queries: query.mock.calls.length };
    };
    await lab.createFinding();
    const one = await count();
    for (let i = 0; i < 8; i++) await lab.close(await lab.createFinding());
    for (let i = 0; i < 8; i++) await lab.createFinding();
    const many = await count();
    query.mockRestore();
    expect([one.open, many.open]).toEqual([1, 9]);
    expect(many.queries).toBe(one.queries);
  });
});

describe('who counts what', () => {
  it('leaves out every finding that the reader cannot open, also closed ones', async () => {
    const shared = await lab.createFinding();
    // Only its owner, its participants and admins see this one, and this one is closed.
    const unplanned = await lab.createFinding({ task: null });
    await lab.close(unplanned);
    const elsewhere = await lab.createAssessment([lab.otherManager]);
    const theirs = await lab.createFinding({
      task: null,
      assessmentId: elsewhere.id,
      owner: lab.otherManager,
    });
    await lab.close(theirs, { kind: 'false_alarm' });
    const everything: [Person, number, number[]][] = [
      [lab.admin, 1, [3, 2]],
      [lab.auditor, 1, [2, 1]],
      [lab.tester, 1, [2, 1]],
      [lab.owner, 1, [2, 1]],
      [lab.manager, 1, [1, 0]],
      [lab.member, 1, [1, 0]],
      [lab.colleague, 1, [1, 0]],
      [lab.otherManager, 0, [1, 1]],
      [lab.outsider, 0, [0, 0]],
    ];
    for (const [who, open, weeks] of everything) {
      const answer = await trend(who);
      expect([answer.open, sum(answer), answer.closing.count]).toEqual([open, weeks, weeks[1]]);
      // Whoever sees nothing gets what an organization without findings gives.
      if (who === lab.outsider) expect(answer.closing.medianDays).toBeNull();
      const { body } = await who.client.call('get', `${lab.base}/findings?limit=100`);
      expect(body.findings).toHaveLength(weeks[0]!);
    }
    // Access counts as it is now.
    await lab.leave(lab.colleague);
    expect(sum(await trend(lab.colleague))).toEqual([0, 0]);
    expect(shared.number).toBeGreaterThan(0);
  });

  it('is 401 without a session, and 404 for outsiders and suspended people', async () => {
    const url = `${lab.base}/findings/trend`;
    expect((await h.newClient().call('get', url)).status).toBe(401);
    const stranger = await h.createPerson(await h.createOrg(), 'admin');
    const platform = await h.createPerson(undefined, 'member', { isPlatformAdmin: true });
    await setMember(h, lab.org, lab.member, { status: 'suspended' });
    for (const who of [stranger, platform, lab.member])
      expect((await who.client.call('get', url)).status).toBe(404);
  });

  it('never counts the findings of another organization', async () => {
    const other = await createLab(h);
    await other.createFinding();
    expect(sum(await trend())).toEqual([0, 0]);
  });
});
