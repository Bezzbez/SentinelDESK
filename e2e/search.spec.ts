import { expect, test, type Page } from '@playwright/test';
import { changeDatabase, checkLayout, createPeople, invite } from './helpers';

const tag = `search-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Asks the API as the person of this page, to have something to look for. */
const ask = <T = { id: string; number: number; slug: string }>(
  page: Page,
  method: string,
  path: string,
  body?: object,
): Promise<T> =>
  page.evaluate(
    async ({ method, url, body }) => {
      const answer = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-SentinelDesk': '1' },
        ...(body && { body: JSON.stringify(body) }),
      });
      if (!answer.ok) throw new Error(`${method} ${url}: ${await answer.text()}`);
      return answer.json();
    },
    { method, url: `/api/v1/orgs/${tag}${path}`, body },
  ) as Promise<T>;

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Search' });
const field = (page: Page) => page.getByRole('combobox', { name: 'Search the organization' });
const results = (page: Page) => dialog(page).getByRole('option');
const wide = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('everything can be found from every page, and the weeks show what was opened and closed', async ({
  browser,
}, info) => {
  test.setTimeout(180_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Search');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('jun'), /member/i);
  await invite(mara, mail('leo'), /member/i);
  const { page: jun } = await join(mail('jun'), 'Jun Park');
  const { page: leo } = await join(mail('leo'), 'Leo Brandt');
  for (const page of [mara, leo]) await page.setViewportSize({ width: 1366, height: 768 });
  await jun.setViewportSize({ width: 390, height: 844 });

  const { members } = await ask<{ members: { id: string; name: string }[] }>(
    mara,
    'GET',
    '/members',
  );
  const [maraId, junId] = ['Mara Lindqvist', 'Jun Park'].map(
    (name) => members.find((member) => member.name === name)!.id,
  );
  const portal = await ask(mara, 'POST', '/projects', {
    name: 'Customer reports',
    leadId: maraId,
    memberIds: [junId],
  });
  const task = await ask(mara, 'POST', `/projects/${portal.slug}/tasks`, {
    title: 'Scope the reports to one customer',
    ownerId: junId,
    startsOn: day(-3),
    endsOn: day(20),
  });
  const system = await ask(mara, 'POST', '/systems', { name: 'Reports API', kind: 'api' });
  const assessment = await ask<{ id: string; version: number }>(mara, 'POST', '/assessments', {
    name: 'Review of the reports',
    scope: 'The reports, on the staging copy.',
    authorizedBy: 'Dana Holm',
    startsOn: day(-30),
    endsOn: day(30),
    systemIds: [system.id],
  });
  await ask(mara, 'POST', `/assessments/${assessment.id}/status`, {
    status: 'active',
    version: assessment.version,
  });
  const add = (title: string, severity: string, ownerId = maraId) =>
    ask<{ number: number; version: number }>(
      mara,
      'POST',
      `/assessments/${assessment.id}/findings`,
      {
        title,
        severity,
        ownerId,
        systemId: system.id,
        dueOn: day(25),
      },
    );
  const seen = await add('Reports readable across customers', 'high');
  await ask(mara, 'POST', `/findings/${seen.number}/task`, {
    taskId: task.id,
    version: seen.version,
  });
  const hidden = await add('Old reports stay in the cache', 'critical');

  await test.step('Ctrl+K, a number and Enter open a finding from any page', async () => {
    await mara.goto(`${home}/people`);
    await expect(mara.getByRole('table')).toBeVisible();
    await mara.keyboard.press('Control+k');
    await expect(field(mara)).toBeFocused();
    // Faster than the answer can come.
    await mara.keyboard.type(`sd${hidden.number}`);
    await mara.keyboard.press('Enter');
    await expect(mara).toHaveURL(`${home}/findings/${hidden.number}`);
    await expect(
      mara.getByRole('heading', { level: 1, name: 'Old reports stay in the cache' }),
    ).toBeVisible();
    await expect(dialog(mara)).toHaveCount(0);
    await expect(mara.locator('main')).toBeFocused();
  });

  await test.step('"/" opens it outside of fields, and the arrow keys choose', async () => {
    await mara.goto(`${home}/findings`);
    await mara.getByLabel('Search findings by title or number').click();
    await mara.keyboard.type('/');
    await expect(dialog(mara)).toHaveCount(0);
    await mara.goto(`${home}/settings`);
    await expect(mara.getByRole('heading', { level: 1 })).toBeVisible();
    await mara.locator('h1').focus();
    await mara.keyboard.press('/');
    await expect(field(mara)).toHaveValue('');
    await mara.keyboard.type('report');
    await expect(dialog(mara).getByText('6 results')).toBeVisible();
    await expect(results(mara)).toHaveText([
      `SD-${hidden.number} Old reports stay in the cache Critical, Open`,
      `SD-${seen.number} Reports readable across customers High, Open`,
      'Scope the reports to one customer To do, Customer reports',
      'Customer reports Active',
      'Review of the reports Active',
      'Reports API API, production',
    ]);
    const chosen = dialog(mara).getByRole('option', { selected: true });
    await expect(chosen).toContainText('Old reports');
    for (let i = 0; i < 3; i++) await mara.keyboard.press('ArrowDown');
    await expect(chosen).toHaveText('Customer reports Active');
    await expect(field(mara)).toHaveAttribute(
      'aria-activedescendant',
      (await chosen.getAttribute('id'))!,
    );
    await mara.screenshot({ path: info.outputPath('search-1366.png') });

    for (const width of [1440, 1024, 860, 390, 320]) {
      await mara.setViewportSize({ width, height: width < 700 ? 700 : 768 });
      expect(await wide(mara), `at ${width} px`).toBeLessThanOrEqual(0);
      const box = (await dialog(mara).boundingBox())!;
      expect(box.x >= 0 && box.x + box.width <= width, `fits ${width} px`).toBe(true);
      expect(box.y + box.height, `is as high as ${width} px allows`).toBeLessThanOrEqual(768);
      await expect(dialog(mara).getByRole('button', { name: 'Close' })).toBeInViewport();
      await mara.screenshot({ path: info.outputPath(`search-${width}.png`) });
    }
    await mara.setViewportSize({ width: 1366, height: 768 });
    await mara.emulateMedia({ forcedColors: 'active' });
    await expect(chosen).toHaveCSS('outline-style', 'solid');
    await mara.screenshot({ path: info.outputPath('search-forced-colors.png') });
    await mara.emulateMedia({ forcedColors: 'none' });
    await mara.keyboard.press('Escape');
    await expect(dialog(mara)).toHaveCount(0);
    await expect(mara.locator('h1')).toBeFocused();
  });

  await test.step('a phone has a button for it, and hidden things look like missing ones', async () => {
    await jun.goto(home);
    await jun.getByRole('button', { name: 'Search' }).filter({ visible: true }).click();
    await field(jun).fill('reports');
    await expect(results(jun)).toHaveText([
      `SD-${seen.number} Reports readable across customers High, Open`,
      'Scope the reports to one customer To do, Customer reports',
      'Customer reports Active',
    ]);
    await jun.screenshot({ path: info.outputPath('search-phone.png') });
    const missing = hidden.number === 9999 ? 9998 : 9999;
    for (const number of [hidden.number, missing]) {
      await field(jun).fill(`SD-${number}`);
      await expect(dialog(jun).getByRole('status')).toHaveText(
        `Nothing found for “SD-${number}” Try another word, or fewer of them. You only find what you have access to.`,
      );
      await expect(results(jun)).toHaveCount(0);
    }
    await field(jun).fill('jun p');
    await results(jun).filter({ hasText: 'Jun Park' }).click();
    await expect(jun).toHaveURL(`${home}/people?search=Jun+Park`);
    await expect(jun.getByRole('row').filter({ hasText: 'Jun Park' })).toBeVisible();
  });

  await test.step('without a connection it says so', async () => {
    await mara.context().setOffline(true);
    await mara.keyboard.press('Control+k');
    await field(mara).fill('customer');
    await expect(dialog(mara).getByRole('alert')).toContainText("We can't reach SentinelDesk");
    await mara.context().setOffline(false);
    await dialog(mara).getByRole('button', { name: 'Try again' }).click();
    await expect(results(mara).first()).toBeVisible();
    await dialog(mara).getByRole('button', { name: 'Close' }).click();
  });

  const weeks = (page: Page) => page.getByRole('region', { name: 'Opened and closed' });
  await test.step('a new organization is told that it is too early for a trend', async () => {
    await mara.goto(home);
    await expect(weeks(mara)).toContainText('It is too early for a trend.');
    await expect(weeks(mara).getByRole('table')).toHaveCount(0);
  });

  await test.step('later the weeks show what each person can see', async () => {
    const past: [ago: number, lasted: number | null][] = [
      [75, 9],
      [74, 30],
      [60, 4],
      [59, null],
      [44, 12],
      [43, 20],
      [42, null],
      [24, 6],
      [16, null],
      [10, 5],
    ];
    for (const [i, [ago, lasted]] of past.entries()) {
      // Whoever owned one cannot close it without a fix.
      const { number, version } = await add(`Older problem ${i + 1}`, 'medium', junId);
      if (lasted !== null)
        await ask(mara, 'POST', `/findings/${number}/closure`, {
          kind: 'false_alarm',
          reason: 'Not a problem after all.',
          version,
        });
      const of = `from organization o where o.slug = $1 and f.organization_id = o.id and f.number = $2`;
      await changeDatabase(
        `update finding f set created_at = now() - $3 * interval '1 day' ${of}`,
        [tag, number, ago],
      );
      if (lasted !== null)
        await changeDatabase(
          `update closure c set at = now() - $3 * interval '1 day' from finding f, organization o
            where o.slug = $1 and f.organization_id = o.id and f.number = $2 and c.finding_id = f.id`,
          [tag, number, ago - lasted],
        );
    }
    await changeDatabase(
      `update organization set created_at = now() - interval '200 days' where slug = $1`,
      [tag],
    );

    await mara.goto(home);
    await expect(weeks(mara)).toContainText('Findings you can see, in the last 12 weeks');
    await expect(weeks(mara)).toContainText('days to close, the median of 7');
    await weeks(mara).getByText('Every week as a table').click();
    const rows = weeks(mara).getByRole('table').getByRole('row');
    await expect(rows).toHaveCount(13);
    const sums = async (page: Page) =>
      weeks(page)
        .getByRole('table')
        .evaluate((table: HTMLTableElement) =>
          [1, 2].map((column) =>
            [...table.tBodies[0]!.rows].reduce(
              (sum, row) => sum + Number(row.cells[column]!.textContent),
              0,
            ),
          ),
        );
    expect(await sums(mara)).toEqual([12, 7]);
    await weeks(mara).getByText('Every week as a table').click();
    await weeks(mara).locator('svg:has(g) > rect').first().hover();
    await expect(weeks(mara)).toContainText('Week of');
    await weeks(mara).screenshot({ path: info.outputPath('weeks-pointed.png') });
    await checkLayout(mara, 'home-weeks', info);

    // Jun owns the older ones and sees the project of another. Leo sees none of them.
    await jun.goto(home);
    await weeks(jun).getByText('Every week as a table').click();
    expect(await sums(jun)).toEqual([11, 7]);
    await weeks(jun).scrollIntoViewIfNeeded();
    await jun.screenshot({ path: info.outputPath('weeks-phone.png') });
    await leo.goto(home);
    await expect(weeks(leo)).toContainText('None was opened or closed.');
    await expect(weeks(leo)).toContainText('0');
  });

  await test.step('both work with high contrast, without motion and with large text', async () => {
    await mara.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await mara.goto(home);
    await expect(weeks(mara)).toContainText('open now');
    await weeks(mara).screenshot({ path: info.outputPath('weeks-forced-colors.png') });
    await mara.emulateMedia({ forcedColors: 'none', reducedMotion: null });
    for (const [page, width] of [
      [mara, 1366],
      [jun, 390],
    ] as const) {
      await page.goto(home);
      await expect(weeks(page)).toContainText('open now');
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      expect(await wide(page), `large text at ${width} px`).toBeLessThanOrEqual(0);
      await weeks(page).screenshot({ path: info.outputPath(`weeks-large-text-${width}.png`) });
      // The last place of the bar is reachable too.
      if (width === 390)
        await expect(page.getByRole('button', { name: 'More', exact: true })).toBeInViewport({
          ratio: 1,
        });
      await page.keyboard.press('Control+k');
      await field(page).fill('reports');
      await expect(results(page).first()).toBeVisible();
      expect(await wide(page), `search with large text at ${width} px`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: info.outputPath(`search-large-text-${width}.png`) });
      await page.keyboard.press('Escape');
    }
  });
  expect(problems).toEqual([]);
});
