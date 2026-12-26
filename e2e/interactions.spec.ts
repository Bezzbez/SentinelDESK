import { expect, test, type Page } from '@playwright/test';
import { createPeople, invite } from './helpers';

const tag = `touch-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const wide = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const light = 'rgb(233, 238, 246)';
const dark = 'rgb(8, 13, 24)';

/** A finger that goes from one place to another. Mouse events alone would not scroll or cancel. */
async function push(page: Page, from: { x: number; y: number }, by: number) {
  const touch = await page.context().newCDPSession(page);
  const at = (x: number) => [{ x: from.x + x, y: from.y }];
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let step = 1; step <= 8; step++)
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: at((by * step) / 8),
    });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
}

test('holding, swiping, archiving and the colors', async ({ browser, browserName }, info) => {
  test.setTimeout(150_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Touch');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('jun'), /member/i);
  const { page: jun } = await join(mail('jun'), 'Jun Park');

  await test.step('a team is deleted only after holding long enough', async () => {
    await mara.goto(`${home}/people/teams`);
    await mara.getByRole('button', { name: 'New team' }).first().click();
    await mara.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Engineering');
    await mara.getByRole('dialog').getByRole('button').last().click();
    await expect(mara.getByRole('dialog')).toHaveCount(0);
    await mara.getByRole('button', { name: 'Actions for Engineering' }).click();
    await mara.getByRole('menuitem', { name: 'Delete' }).click();
    const button = mara.getByRole('button', { name: 'Delete the team' });
    for (let i = 0; i < 4; i++) await button.click();
    await button.click({ delay: 500 });
    await mara.waitForTimeout(400);
    await expect(button).toBeVisible();
    await button.click({ delay: 1_300 });
    await expect(mara.getByRole('dialog')).toHaveCount(0);
    await expect(mara.getByRole('button', { name: 'Actions for Engineering' })).toHaveCount(0);
  });

  await test.step('three tasks for Jun', async () => {
    await mara.evaluate(async (org) => {
      const ask = async (method: string, path: string, body?: object) => {
        const answer = await fetch(`/api/v1/orgs/${org}${path}`, {
          method,
          headers: { 'Content-Type': 'application/json', 'X-SentinelDesk': '1' },
          ...(body && { body: JSON.stringify(body) }),
        });
        if (!answer.ok) throw new Error(`${path}: ${await answer.text()}`);
        return answer.json();
      };
      const { members } = await ask('GET', '/members');
      const idOf = (name: string) =>
        members.find((member: { name: string }) => member.name === name).id as string;
      const project = await ask('POST', '/projects', {
        name: 'Customer portal',
        leadId: idOf('Mara Lindqvist'),
        memberIds: [idOf('Jun Park')],
      });
      for (const title of ['Revoke old sessions', 'Rotate the keys', 'Check every address'])
        await ask('POST', `/projects/${project.slug}/tasks`, {
          title,
          ownerId: idOf('Jun Park'),
          startsOn: '2026-01-01',
          endsOn: '2099-01-01',
        });
    }, tag);
  });

  const list = jun.getByRole('list', { name: 'Notifications' });
  const row = (name: string) => list.getByRole('listitem').filter({ hasText: name });

  await test.step('a notification is pushed aside with a finger and archived', async () => {
    test.skip(browserName !== 'chromium', 'only this browser lets a test use a finger');
    await jun.setViewportSize({ width: 390, height: 844 });
    await jun.goto(`${home}/notifications`);
    await expect(row('Rotate the keys')).toBeVisible();
    const box = (await row('Rotate the keys').boundingBox())!;
    const finger = { x: box.x + box.width - 90, y: box.y + box.height / 2 };
    await push(jun, finger, -20);
    const closed = row('Rotate the keys').locator('[inert]');
    await expect(closed).toHaveCount(1);
    await push(jun, finger, -150);
    await expect(closed).toHaveCount(0);
    const archive = row('Rotate the keys').getByRole('button', { name: 'Archive' });
    await expect(archive).toBeVisible();
    await expect(jun, 'a swipe is not a click').toHaveURL(/notifications$/);
    await jun.waitForTimeout(300);
    await jun.screenshot({ path: info.outputPath('swiped.png') });
    expect(await wide(jun)).toBeLessThanOrEqual(0);
    await archive.click();
    await expect(row('Rotate the keys')).toHaveCount(0);
    await expect(jun.getByRole('link', { name: 'Notifications, 2 unread' }).first()).toBeVisible();
  });

  await test.step('the menu does the same by keyboard, and it can come back', async () => {
    await jun.setViewportSize({ width: 1366, height: 768 });
    await jun.goto(`${home}/notifications`);
    await jun.getByRole('button', { name: 'Actions for Check every address' }).press('Enter');
    await jun.getByRole('menuitem', { name: 'Archive' }).press('Enter');
    await expect(row('Check every address')).toHaveCount(0);
    await jun.getByRole('link', { name: 'Archived' }).click();
    await expect(row('Check every address')).toBeVisible();
    await jun.getByRole('button', { name: 'Actions for Check every address' }).press('Enter');
    await jun.getByRole('menuitem', { name: 'Move back' }).press('Enter');
    await expect(row('Check every address')).toHaveCount(0);
    await jun.getByRole('link', { name: 'All', exact: true }).click();
    await expect(row('Check every address')).toBeVisible();
    await jun.reload();
    await expect(row('Check every address')).toBeVisible();
  });

  await test.step('light colors are there from the first byte, and stay', async () => {
    await jun.goto('/account');
    expect(await background(jun)).toBe(dark);
    await jun.getByRole('switch', { name: 'Light colors' }).click();
    await expect.poll(() => background(jun)).toBe(light);
    await expect(jun.locator('html[data-wipe]')).toHaveCount(0);
    await expect(jun.getByRole('switch', { name: 'Light colors' })).toBeChecked();
    const answer = await jun.request.get(home, { headers: { 'Sec-Fetch-Dest': 'document' } });
    expect(await answer.text()).toMatch(/<html[^>]* data-theme="light"/);
    // Again and again, faster than the circle.
    for (let i = 0; i < 5; i++)
      await jun.getByRole('button', { name: /^Use (dark|light) colors$/ }).click({ delay: 10 });
    await expect.poll(() => background(jun)).toBe(dark);
    await jun.getByRole('button', { name: 'Use light colors' }).press('Enter');
    await expect.poll(() => background(jun)).toBe(light);
  });

  await test.step('a saved name shows its check', async () => {
    await jun.getByLabel('Name', { exact: true }).fill('Jun Park-Lee');
    await jun.getByRole('button', { name: 'Save the name' }).click();
    await expect(jun.getByText('Saved', { exact: true })).toBeVisible();
    await expect(jun.getByText('Saved', { exact: true })).toHaveCount(0);
  });
  expect(problems).toEqual([]);
});

test('the pages of the app on the landing page can be turned', async ({ browser }, info) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  // The landing page is always dark, also for someone who works with light colors.
  await page.context().addCookies([{ name: 'theme', value: 'light', url: process.env.E2E_WEB! }]);
  await page.goto('/');
  expect(await background(page)).toBe(dark);
  const tour = page.getByRole('region', { name: 'Pages of SentinelDesk' });
  const title = tour.getByRole('heading', { level: 3 });
  await tour.scrollIntoViewIfNeeded();
  await expect(title).toHaveText('Command center');
  await tour.getByRole('button', { name: 'Next' }).click();
  await expect(title).toHaveText('Finding map');
  await page.waitForTimeout(700);
  await page.screenshot({ path: info.outputPath('tour.png') });
  await page.keyboard.press('End');
  await expect(title).toHaveText('Audit trail');
  await page.keyboard.press('ArrowRight');
  await expect(title).toHaveText('Audit trail');
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText('Project board');
  // Dragged with the mouse.
  const box = (await tour.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + 150, { steps: 6 });
  await page.mouse.up();
  await expect(title).toHaveText('Findings');
  for (const width of [1920, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await wide(page), `${width} px`).toBeLessThanOrEqual(0);
    if (width === 390) {
      await tour.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.screenshot({ path: info.outputPath('tour-390.png') });
    }
  }
  expect(problems).toEqual([]);
  await page.close();
});
