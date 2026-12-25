import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { checkLayout, createPeople, invite } from './helpers';

const tag = `lists-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** The same requests as the forms make, which other tests go through. */
async function post(page: Page, path: string, data: object) {
  const res = await page.request.post(`/api/v1/orgs/${tag}${path}`, {
    data,
    headers: { 'X-SentinelDesk': '1', Origin: process.env.E2E_WEB! },
  });
  return { status: res.status(), body: res.status() < 300 ? await res.json() : null };
}
const links = (page: Page, table: string) =>
  page.getByRole('table', { name: table }).getByRole('link', { name: /^(Fix|=)/ });
const heading = (page: Page, name: string) => page.getByRole('columnheader', { name });
const wide = { width: 1366, height: 768 };
const phone = { width: 390, height: 844 };

test('lists are sorted by the reader and downloaded as they are shown', async ({
  browser,
}, info) => {
  test.setTimeout(150_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Lists');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('jun'), /member/i);
  const { page: jun } = await join(mail('jun'), 'Jun Park');
  await mara.setViewportSize(wide);

  await test.step('there is work to sort', async () => {
    const { members } = await (await mara.request.get(`/api/v1/orgs/${tag}/members`)).json();
    const [me, other] = ['Mara Lindqvist', 'Jun Park'].map(
      (name) => members.find((one: { name: string }) => one.name === name).id as string,
    );
    const project = { name: 'Customer portal', leadId: me, memberIds: [other] };
    const { slug } = (await post(mara, '/projects', project)).body;
    const dates = { startsOn: day(0), endsOn: day(9) };
    for (const [title, ownerId, priority, endsOn] of [
      ['Fix the search', me, 'low', day(2)],
      ['Fix “Äpplen”, all of them', other, 'urgent', day(9)],
      ['=HYPERLINK("https://example.com")', other, 'normal', day(5)],
    ] as const) {
      const task = { title, ownerId, priority, startsOn: day(0), endsOn };
      expect((await post(mara, `/projects/${slug}/tasks`, task)).status).toBeLessThan(300);
    }
    const system = await post(mara, '/systems', { name: 'Reports API', kind: 'api' });
    const systemIds = [system.body.id];
    const { body: review } = await post(mara, '/assessments', {
      ...dates,
      name: 'Winter review',
      scope: 'All reports',
      authorizedBy: 'Halden',
      systemIds,
      participantIds: [other],
    });
    const active = { status: 'active', version: review.version };
    expect((await post(mara, `/assessments/${review.id}/status`, active)).status).toBe(200);
    for (const [title, severity, dueOn] of [
      ['Fix the logs', 'low', day(1)],
      ['Fix the reports', 'critical', day(6)],
    ]) {
      const finding = { title, severity, dueOn, ownerId: me, systemId: systemIds[0] };
      const made = await post(mara, `/assessments/${review.id}/findings`, finding);
      expect(made.status).toBeLessThan(300);
    }
  });

  await test.step('a heading sorts tasks, with the mouse and the keyboard', async () => {
    await mara.goto(`${home}/tasks?owner=everyone`);
    await expect(links(mara, 'Tasks')).toHaveText([/search/, /HYPERLINK/, /Äpplen/]);
    await expect(heading(mara, 'Ends')).toHaveAttribute('aria-sort', 'ascending');
    await expect(mara.getByLabel('Sort by')).toBeHidden();
    await mara.getByRole('button', { name: 'Priority' }).click();
    await expect(links(mara, 'Tasks')).toHaveText([/Äpplen/, /HYPERLINK/, /search/]);
    await expect(heading(mara, 'Priority')).toHaveAttribute('aria-sort', 'descending');
    await mara.keyboard.press('Enter');
    await expect(links(mara, 'Tasks')).toHaveText([/search/, /HYPERLINK/, /Äpplen/]);
    await expect(mara.getByRole('button', { name: 'Priority' })).toBeFocused();
    await expect(mara).toHaveURL(/owner=everyone&sort=priority$/);
    await mara.reload();
    await expect(heading(mara, 'Priority')).toHaveAttribute('aria-sort', 'ascending');
  });

  await test.step('the file has the same rows in the same order', async () => {
    const arriving = mara.waitForEvent('download');
    await mara.getByRole('button', { name: 'Download as CSV' }).click();
    const download = await arriving;
    expect(download.suggestedFilename()).toBe(`tasks-${tag}-${day(0)}.csv`);
    const text = readFileSync(await download.path(), 'utf8');
    expect(text.startsWith('\uFEFFTask,Project,Owner,')).toBe(true);
    const rows = text.split('\r\n').slice(1, -1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/^Fix the search,Customer portal,Mara Lindqvist,To do,Low,/);
    expect(rows[1]).toMatch(/^"'=HYPERLINK\(""https:\/\/example\.com""\)",/);
    expect(rows[2]).toMatch(/^"Fix “Äpplen”, all of them",/);
    await expect(mara.getByText('Downloaded 3 tasks.')).toBeVisible();
  });

  await test.step('on a phone there is a choice instead of headings', async () => {
    await jun.setViewportSize(phone);
    await jun.goto(`${home}/tasks?owner=everyone`);
    await jun.getByLabel('Sort by').selectOption({ label: 'Highest priority' });
    await expect(links(jun, 'Tasks')).toHaveText([/Äpplen/, /HYPERLINK/, /search/]);
    await expect(jun).toHaveURL(/sort=-priority$/);
    // A button that nobody sees must not take the focus.
    await jun.getByRole('button', { name: 'Download as CSV' }).focus();
    await jun.keyboard.press('Tab');
    await expect(jun.getByRole('link', { name: /Äpplen/ })).toBeFocused();
    const arriving = jun.waitForEvent('download');
    await jun.getByRole('button', { name: 'Download as CSV' }).click();
    await arriving;
    await jun.goto(`${home}/people`);
    await expect(jun.getByLabel('Sort by').getByRole('option')).toHaveCount(4);
  });

  await test.step('findings, people and the audit trail', async () => {
    await mara.goto(`${home}/findings`);
    await expect(links(mara, 'Findings')).toHaveText([/reports/, /logs/]);
    await mara.getByRole('button', { name: 'Due', exact: true }).click();
    await expect(links(mara, 'Findings')).toHaveText([/logs/, /reports/]);
    const findings = mara.waitForEvent('download');
    await mara.getByRole('button', { name: 'Download as CSV' }).click();
    expect((await findings).suggestedFilename()).toMatch(/^findings-/);

    await mara.goto(`${home}/people`);
    await mara.getByRole('button', { name: 'Last sign-in' }).click();
    await expect(heading(mara, 'Last sign-in')).toHaveAttribute('aria-sort', 'descending');

    await mara.goto(`${home}/audit?kind=organization`);
    await expect(mara.getByText('Downloaded 2 findings')).toBeVisible();
    const trail = mara.waitForEvent('download');
    await mara.getByRole('button', { name: 'Download as CSV' }).click();
    const text = readFileSync(await (await trail).path(), 'utf8');
    expect(text).toContain('organization.findings_exported');
    expect(text).not.toContain('task.created');
    await jun.goto(`${home}/audit`);
    await expect(jun.getByRole('table')).toBeVisible();
    await expect(jun.getByRole('button', { name: 'Download as CSV' })).toHaveCount(0);
  });

  for (const [name, path] of [
    ['tasks', '/tasks?owner=everyone&sort=-priority'],
    ['findings', '/findings'],
    ['people', '/people'],
    ['assessments', '/findings/assessments'],
    ['audit', '/audit'],
  ] as const) {
    await mara.goto(home + path);
    await expect(mara.getByRole('table')).toBeVisible();
    await checkLayout(mara, `lists-${name}`, info);
  }

  await test.step('a refused file says why', async () => {
    let status = 200;
    for (let i = 0; status === 200 && i < 25; i++) {
      const res = await jun.request.post(`/api/v1/orgs/${tag}/tasks/export`, {
        data: {},
        headers: { 'X-SentinelDesk': '1', Origin: process.env.E2E_WEB! },
      });
      status = res.status();
    }
    expect(status).toBe(429);
    await jun.goto(`${home}/tasks?owner=everyone`);
    await jun.getByRole('button', { name: 'Download as CSV' }).click();
    await expect(
      jun.getByRole('alert').getByText('Too many attempts. Wait a while and try again.'),
    ).toBeVisible();
    await jun.screenshot({ path: info.outputPath('refused-390.png') });
  });

  await test.step('large letters and forced colors', async () => {
    await mara.goto(`${home}/tasks?owner=everyone&sort=-priority`);
    await expect(mara.getByRole('table')).toBeVisible();
    await mara.emulateMedia({ forcedColors: 'active' });
    await mara.screenshot({ path: info.outputPath('forced-1366.png') });
    await mara.emulateMedia({ forcedColors: 'none' });
    await mara.setViewportSize({ width: 1440, height: 900 });
    const cdp = await mara.context().newCDPSession(mara);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    await mara.waitForTimeout(300);
    const extra = await mara.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(extra).toBeLessThanOrEqual(0);
    await mara.screenshot({ path: info.outputPath('large-1440.png') });
  });

  expect(problems).toEqual([]);
});
