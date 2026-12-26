import { expect, test, type Page } from '@playwright/test';
import { createPeople, cutTextOf } from './helpers';

const tag = `repairs-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const shown = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
const step = (page: Page) => page.locator('[aria-current=step]');

/** Two presses at the same place, without looking at the page between them. */
async function pressTwice(page: Page, name: string, apart: number) {
  const box = (await shown(page, name).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.click(x, y);
  await page.waitForTimeout(apart);
  await page.mouse.click(x, y);
  // Long enough for a second step to show, if there was one.
  await page.waitForTimeout(900);
}

/** docs/audit/second: each step here failed in that judgment. */
test('what the second judgment found stays repaired', async ({ browser }) => {
  test.setTimeout(240_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Repairs');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');

  await mara.goto(`${home}/projects`);
  await shown(mara, 'New project').click();
  await mara.getByLabel('Name', { exact: true }).fill('Customer portal');
  await shown(mara, 'Create the project').click();
  await expect(mara.getByRole('heading', { level: 1, name: 'Customer portal' })).toBeVisible();
  for (const title of ['Revoke old sessions', 'Rotate the keys', 'Check every address']) {
    await shown(mara, 'New task').click();
    await mara.getByLabel('Title').fill(title);
    await mara.getByLabel('Start date').fill(day(0));
    await mara.getByLabel('End date').fill(day(20));
    await shown(mara, 'Create the task').click();
    await expect(mara.getByRole('dialog')).toHaveCount(0);
  }

  await test.step('a double click moves a task one step, and focus stays', async () => {
    for (const [title, apart] of [
      ['Revoke old sessions', 150],
      ['Rotate the keys', 250],
      ['Check every address', 400],
    ] as const) {
      await mara.goto(`${home}/tasks`);
      await mara.getByRole('link', { name: title }).click();
      await expect(mara.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await pressTwice(mara, 'Start the task', apart);
      await expect(step(mara)).toHaveText('In progress');
      await expect(mara.getByText(/Someone else changed/)).toHaveCount(0);
      expect(await mara.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
    }
  });

  await test.step('a double click moves a finding one step, and focus is not lost', async () => {
    const dialog = mara.getByRole('dialog');
    const field = (name: string) => dialog.getByLabel(name, { exact: true });
    const send = async (name: string) => {
      await dialog.getByRole('button', { name, exact: true }).click();
      await expect(dialog).toHaveCount(0);
    };
    await mara.goto(`${home}/findings/systems`);
    await shown(mara, 'New system').click();
    await field('Name').fill('Billing API');
    await dialog.getByLabel('Kind').selectOption({ label: 'API' });
    await send('Add the system');
    await mara.goto(`${home}/findings/assessments`);
    await shown(mara, 'New assessment').click();
    await field('Name').fill('Winter test');
    await dialog.getByLabel('End date').fill(day(30));
    await dialog.getByRole('checkbox', { name: 'Billing API' }).check();
    await dialog.getByRole('textbox', { name: 'Scope' }).fill('The staging copy.');
    await dialog.getByLabel('Authorized by').fill('Dana Holm');
    await send('Save the draft');
    await expect(mara.getByRole('heading', { level: 1, name: 'Winter test' })).toBeVisible();
    await shown(mara, 'Start').click();
    await send('Start the assessment');
    for (const title of [
      'Reports readable across organizations and in every exported file',
      'Sessions survive a password change',
    ]) {
      await mara.goto(`${home}/findings`);
      await shown(mara, 'New finding').click();
      await dialog.getByLabel('Title').fill(title);
      await dialog.getByRole('textbox', { name: 'Description' }).fill('Seen with two accounts.');
      await dialog.getByLabel('Severity').selectOption({ label: 'High' });
      await dialog.getByLabel('Owner').selectOption({ label: 'Mara Lindqvist' });
      await dialog.getByLabel('Due date').fill(day(5));
      await send('Record the finding');
      await expect(mara.getByRole('heading', { level: 1, name: title })).toBeVisible();
    }
    await shown(mara, 'Plan the fix').click();
    await send('Plan the fix');

    await pressTwice(mara, 'Start the fix', 250);
    await expect(step(mara)).toHaveText('In progress');
    await expect(mara.getByText(/Someone else changed/)).toHaveCount(0);
    await expect(shown(mara, 'Send to retest')).toBeEnabled();
    await shown(mara, 'Send to retest').press('Enter');
    await expect(step(mara)).toHaveText('Retest');
    await expect(mara.getByRole('region', { name: 'Status' })).toBeFocused();
  });

  await test.step('deleting a team leaves focus on the page', async () => {
    await mara.goto(`${home}/people/teams`);
    await shown(mara, 'New team').click();
    await mara.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Engineering');
    await mara.getByRole('dialog').getByRole('button').last().click();
    await expect(mara.getByRole('dialog')).toHaveCount(0);
    await shown(mara, 'Actions for Engineering').press('Enter');
    await mara.getByRole('menuitem', { name: 'Delete' }).press('Enter');
    await shown(mara, 'Delete the team').press('Enter', { delay: 1_300 });
    await expect(mara.getByRole('dialog')).toHaveCount(0);
    await expect(mara.getByRole('heading', { level: 1 })).toBeFocused();
  });

  await test.step('on a phone the first finding is in view, and the map fits', async () => {
    await mara.setViewportSize({ width: 390, height: 844 });
    await mara.goto(`${home}/findings`);
    // Both are due on the same day, so either may come first.
    const first = mara.getByRole('table').getByRole('link').first();
    await expect(first).toBeVisible();
    expect((await first.boundingBox())!.y).toBeLessThan(700);
    await expect(mara.getByLabel('Plan', { exact: true })).toBeHidden();
    await shown(mara, 'Filters').click();
    await mara.getByLabel('Plan', { exact: true }).selectOption('none');
    await expect(mara.getByText('1 finding', { exact: true })).toBeVisible();
    await expect(mara.getByRole('button', { name: 'Filters, 1 in use' })).toBeVisible();
    for (const width of [390, 375, 320])
      for (const page of ['/findings/map', '/findings/assessments', '/findings', '/people', '']) {
        await mara.goto(home + page);
        await expect(mara.getByRole('heading', { level: 1 })).toBeVisible();
        await mara.waitForLoadState('networkidle');
        expect(await cutTextOf(mara, width), `${page} at ${width} px`).toEqual([]);
      }
    await mara.goto('/account');
    await expect(mara.getByRole('button', { name: /authenticator app/ })).toBeVisible();
    expect(await cutTextOf(mara, 320), 'the account at 320 px').toEqual([]);
    await mara.setViewportSize({ width: 1366, height: 768 });
  });

  await test.step('clearing a search leaves focus on the page', async () => {
    await mara.goto(`${home}/tasks?search=nothing-like-this&owner=everyone`);
    await mara.getByRole('heading', { name: 'No matching tasks' }).waitFor();
    await mara.getByRole('button', { name: /^Show/ }).press('Enter');
    await expect(mara.getByRole('heading', { level: 1 })).toBeFocused();
  });

  await test.step('an unknown address keeps the menu', async () => {
    await mara.goto(`${home}/nothing/here`);
    await expect(mara.getByRole('heading', { name: "We couldn't find this page" })).toBeVisible();
    await expect(mara.getByRole('navigation', { name: 'Main' }).first()).toBeVisible();
  });

  await test.step('on a Mac the page from the server is kept, with what is typed', async () => {
    const mac = await browser.newContext({
      storageState: await mara.context().storageState(),
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
    });
    const page = await mac.newPage();
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }),
    );
    page.on('pageerror', (error) => problems.push(`On a Mac: ${error}`));
    page.on('console', (one) => one.type() === 'error' && problems.push(`On a Mac: ${one.text()}`));
    await page.goto(`${home}/tasks`);
    await expect(page.getByText('⌘ K')).toBeVisible();
    await mac.close();
  });

  expect(problems).toEqual([]);
});
